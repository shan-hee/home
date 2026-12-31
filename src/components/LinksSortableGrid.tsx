import { DndContext, DragOverlay, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useCallback, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, WheelEvent } from "react";
import { createPortal } from "react-dom";
import { AnimateIcon, PlusIcon } from "@/components/icons";
import ItemContextMenu from "@/components/ItemContextMenu";
import LinkManagerDialog, { type LinkScope } from "@/components/LinkManagerDialog";
import { LINKS_TAB_ALL, LINKS_TAB_PRIVATE } from "@/components/Links";
import SiteLinkIcon from "@/components/SiteLinkIcon";
import useDragCursorLock from "@/composables/useDragCursorLock";
import useLongPressContextMenu from "@/composables/useLongPressContextMenu";
import { ApiClientError } from "@/services/apiClient";
import { savePrivateContentSection, saveSiteContentSection } from "@/services/siteContentEditor";
import { usePrivateContentStore } from "@/stores/privateContent";
import { useShareTargetStore } from "@/stores/shareTarget";
import { useSiteContentStore } from "@/stores/siteContent";
import type { SiteLinkConfig } from "@/typings/siteContent";
import { toast } from "@/ui/toast";
import { getContextMenuPosition, type ContextMenuPosition } from "@/utils/contextMenuPosition";
import NavigationSafePointerSensor, { NAVIGATION_SAFE_POINTER_SENSOR_OPTIONS } from "@/utils/NavigationSafePointerSensor";

const PAGE_SIZE = 12;

interface SiteLinkEntry {
  id: string;
  item: SiteLinkConfig;
  index: number;
}

interface LinkContextMenu extends ContextMenuPosition {
  id: string;
}

interface DragOverlaySize {
  width: number;
  height: number;
}

type EditorState =
  | {
    mode: "new";
    initial: SiteLinkConfig | null;
    scope: LinkScope;
    autoFetchFavicon?: boolean;
    isShareTarget?: boolean;
  }
  | {
    mode: "edit";
    index: number;
    scope: LinkScope;
  };

const siteLinkIdentity = (item: SiteLinkConfig) => JSON.stringify([
  item.name,
  item.link,
  item.iconMode,
  item.iconValue,
  item.iconColor,
  item.category || "",
]);

const saveErrorMessage = (reason: unknown) => {
  if (reason instanceof ApiClientError && reason.status === 409) return "列表已在其它页面更新，请重试";
  return reason instanceof ApiClientError ? reason.message : "保存失败，请稍后再试";
};

interface SortableSiteLinkProps extends SiteLinkEntry {
  disabled: boolean;
  onOpenMenu: (clientX: number, clientY: number, id: string) => void;
}

function SortableSiteLink({ id, item, disabled, onOpenMenu }: SortableSiteLinkProps) {
  const { setNodeRef, setActivatorNodeRef, transform, transition, isDragging, listeners } = useSortable({ id, disabled });
  const longPress = useLongPressContextMenu((clientX, clientY) => onOpenMenu(clientX, clientY, id), disabled);

  const openContextMenu = (event: ReactMouseEvent) => {
    if (disabled) return;
    event.preventDefault();
    event.stopPropagation();
    onOpenMenu(event.clientX, event.clientY, id);
  };

  const openContextMenuFromKeyboard = (event: KeyboardEvent) => {
    if (disabled || (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10"))) return;
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    onOpenMenu(bounds.left + 8, bounds.bottom, id);
  };

  const startPointerInteraction = (event: ReactPointerEvent) => {
    longPress.onPointerDown(event);
    listeners?.onPointerDown?.(event);
  };

  return (
    <div
      ref={setNodeRef}
      className={`link-column${isDragging ? " is-dragging" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="item">
        <a
          ref={setActivatorNodeRef}
          className="site-icon cards"
          href={item.link}
          draggable={false}
          aria-label={item.name}
          style={{ color: item.iconColor }}
          title={item.category ? `${item.name} · ${item.category}` : item.name}
          onContextMenu={openContextMenu}
          onKeyDown={openContextMenuFromKeyboard}
          onPointerDown={startPointerInteraction}
          onPointerMove={longPress.onPointerMove}
          onPointerUp={longPress.onPointerUp}
          onPointerCancel={longPress.onPointerCancel}
          onClickCapture={longPress.onClickCapture}
        >
          <SiteLinkIcon link={item} />
        </a>
        <span className="name text-truncate-ellipsis">{item.name}</span>
      </div>
    </div>
  );
}

function SiteLinkDragOverlay({ item, size }: { item: SiteLinkConfig; size: DragOverlaySize | null }) {
  return (
    <div className="site-drag-overlay" style={size || undefined}>
      <span className="site-icon" style={{ color: item.iconColor }} aria-hidden="true"><SiteLinkIcon link={item} /></span>
      <span className="name text-truncate-ellipsis">{item.name}</span>
    </div>
  );
}

interface LinksSortableGridProps {
  publicLinks: SiteLinkConfig[];
  privateLinks: SiteLinkConfig[];
  categories: string[];
  activeTab: string;
  onSwitchTab: (tab: string) => void;
}

export default function LinksSortableGrid({
  publicLinks,
  privateLinks,
  categories,
  activeTab,
  onSwitchTab,
}: LinksSortableGridProps) {
  const sharePending = useShareTargetStore((state) => state.pending);
  const [optimisticPublic, setOptimisticPublic] = useState<{ base: SiteLinkConfig[]; list: SiteLinkConfig[] } | null>(null);
  const [optimisticPrivate, setOptimisticPrivate] = useState<{ base: SiteLinkConfig[]; list: SiteLinkConfig[] } | null>(null);
  const [editorState, setEditorState] = useState<EditorState | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragOverlaySize, setDragOverlaySize] = useState<DragOverlaySize | null>(null);
  const [contextMenu, setContextMenu] = useState<LinkContextMenu | null>(null);
  const [saving, setSaving] = useState(false);
  const [pageState, setPageState] = useState<{ tab: string; page: number }>({ tab: activeTab, page: 0 });
  const trackRef = useRef<HTMLDivElement>(null);
  const wheelLockRef = useRef(0);
  const sensors = useSensors(useSensor(NavigationSafePointerSensor, NAVIGATION_SAFE_POINTER_SENSOR_OPTIONS));
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  useDragCursorLock(activeId !== null);

  const orderedPublic = optimisticPublic && optimisticPublic.base === publicLinks ? optimisticPublic.list : publicLinks;
  const orderedPrivate = optimisticPrivate && optimisticPrivate.base === privateLinks ? optimisticPrivate.list : privateLinks;

  const isPrivateTab = activeTab === LINKS_TAB_PRIVATE;
  const isFilteredCategory = !isPrivateTab && activeTab !== LINKS_TAB_ALL;
  const activeScope: LinkScope = isPrivateTab ? "private" : "public";
  const currentScopeLinks = isPrivateTab ? orderedPrivate : orderedPublic;

  const entries = useMemo<SiteLinkEntry[]>(() => {
    const occurrences = new Map<string, number>();
    const allEntries = currentScopeLinks.map((item, index) => {
      const identity = siteLinkIdentity(item);
      const occurrence = occurrences.get(identity) || 0;
      occurrences.set(identity, occurrence + 1);
      return { id: `${activeScope}:${identity}#${occurrence}`, item, index };
    });
    if (!isFilteredCategory) return allEntries;
    return allEntries.filter((entry) => entry.item.category?.trim() === activeTab);
  }, [activeScope, activeTab, currentScopeLinks, isFilteredCategory]);

  const pages = useMemo(() => {
    const slots = entries.length + 1;
    const result: SiteLinkEntry[][] = [];
    const count = Math.max(1, Math.ceil(slots / PAGE_SIZE));
    for (let pageIndex = 0; pageIndex < count; pageIndex += 1) {
      result.push(entries.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE));
    }
    return result;
  }, [entries]);

  const rawPage = pageState.tab === activeTab ? pageState.page : 0;
  const clampedPage = Math.min(rawPage, pages.length - 1);

  const effectiveEditor: EditorState | null = editorState ?? (sharePending
    ? {
      mode: "new",
      initial: {
        name: sharePending.name,
        link: sharePending.link,
        iconMode: "icon",
        iconValue: "ri:links-fill",
        iconColor: "#25A7F0",
      },
      scope: "public",
      autoFetchFavicon: true,
      isShareTarget: true,
    }
    : null);

  const goToPage = useCallback((nextPage: number) => {
    const track = trackRef.current;
    if (!track) return;
    const target = Math.max(0, Math.min(pages.length - 1, nextPage));
    const pageEl = track.children.item(target) as HTMLElement | null;
    if (pageEl) {
      track.scrollTo({ left: pageEl.offsetLeft, behavior: "smooth" });
      setPageState({ tab: activeTab, page: target });
    }
  }, [activeTab, pages.length]);

  const handleScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || pages.length <= 1) return;
    const step = track.clientWidth + 40;
    if (step <= 0) return;
    const next = Math.max(0, Math.min(pages.length - 1, Math.round(track.scrollLeft / step)));
    setPageState({ tab: activeTab, page: next });
  }, [activeTab, pages.length]);

  const handleWheel = useCallback((event: WheelEvent<HTMLDivElement>) => {
    if (pages.length <= 1 || activeId !== null) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (Math.abs(delta) < 10) return;
    const now = Date.now();
    if (now - wheelLockRef.current < 260) return;
    const direction = delta > 0 ? 1 : -1;
    const next = clampedPage + direction;
    if (next < 0 || next >= pages.length) return;
    wheelLockRef.current = now;
    goToPage(next);
  }, [activeId, clampedPage, goToPage, pages.length]);

  const saveScopeList = async (scope: LinkScope, next: SiteLinkConfig[], successMessage?: string) => {
    if (scope === "private") {
      setOptimisticPrivate({ base: privateLinks, list: next });
      try {
        const saved = await savePrivateContentSection("privateLinks", next);
        setOptimisticPrivate({ base: usePrivateContentStore.getState().sections.privateLinks, list: saved });
        if (successMessage) toast.success(successMessage);
        return true;
      } catch (reason) {
        setOptimisticPrivate(null);
        toast.error(saveErrorMessage(reason));
        return false;
      }
    }
    setOptimisticPublic({ base: publicLinks, list: next });
    try {
      const saved = await saveSiteContentSection("siteLinks", next);
      setOptimisticPublic({ base: useSiteContentStore.getState().snapshot.sections.siteLinks, list: saved });
      if (successMessage) toast.success(successMessage);
      return true;
    } catch (reason) {
      setOptimisticPublic(null);
      toast.error(saveErrorMessage(reason));
      return false;
    }
  };

  const saveList = async (scope: LinkScope, next: SiteLinkConfig[], successMessage: string) => {
    setSaving(true);
    try {
      return await saveScopeList(scope, next, successMessage);
    } finally {
      setSaving(false);
    }
  };

  const closeEditor = () => {
    if (effectiveEditor?.mode === "new" && effectiveEditor.isShareTarget) {
      useShareTargetStore.getState().clear();
    }
    setEditorState(null);
  };

  const submitEditor = async (value: SiteLinkConfig, chosenScope?: LinkScope) => {
    if (!effectiveEditor || saving) return false;
    const targetScope = chosenScope ?? effectiveEditor.scope;
    setSaving(true);
    try {
      if (effectiveEditor.mode === "new") {
        const targetList = targetScope === "private" ? orderedPrivate : orderedPublic;
        const saved = await saveScopeList(
          targetScope,
          [...targetList, value],
          targetScope === "private" ? "已添加到私密导航" : "网站已添加",
        );
        if (saved) {
          if (effectiveEditor.isShareTarget) useShareTargetStore.getState().clear();
          setEditorState(null);
          if (targetScope === "private" && activeTab !== LINKS_TAB_PRIVATE) {
            onSwitchTab(LINKS_TAB_PRIVATE);
          }
        }
        return saved;
      }

      const sourceScope = effectiveEditor.scope;
      const sourceList = sourceScope === "private" ? orderedPrivate : orderedPublic;
      if (targetScope === sourceScope) {
        const next = sourceList.map((item, index) => (index === effectiveEditor.index ? value : item));
        const saved = await saveScopeList(sourceScope, next, "网站已更新");
        if (saved) setEditorState(null);
        return saved;
      }

      // Moving across public <-> private: save destination first so any R2 site_icon stays referenced during the move.
      const destList = targetScope === "private" ? orderedPrivate : orderedPublic;
      const destSaved = await saveScopeList(targetScope, [...destList, value]);
      if (!destSaved) return false;
      const sourceNext = sourceList.filter((_, index) => index !== effectiveEditor.index);
      const sourceSaved = await saveScopeList(
        sourceScope,
        sourceNext,
        targetScope === "private" ? "已移至私密导航" : "已移至公开导航",
      );
      if (sourceSaved) {
        setEditorState(null);
        onSwitchTab(targetScope === "private" ? LINKS_TAB_PRIVATE : LINKS_TAB_ALL);
      }
      return sourceSaved;
    } finally {
      setSaving(false);
    }
  };

  const deleteAt = async (scope: LinkScope, index: number) => {
    const list = scope === "private" ? orderedPrivate : orderedPublic;
    if (saving || !list[index]) return;
    const next = list.filter((_, itemIndex) => itemIndex !== index);
    const saved = await saveList(scope, next, "网站已删除");
    if (saved && editorState?.mode === "edit" && editorState.scope === scope && editorState.index === index) {
      setEditorState(null);
    }
  };

  const moveEntry = async (entry: SiteLinkEntry, mode: "top" | "prev" | "next") => {
    if (saving) return;
    const visiblePos = entries.findIndex((item) => item.id === entry.id);
    if (visiblePos < 0) return;
    let targetIndex: number;
    if (mode === "top") {
      targetIndex = 0;
    } else if (mode === "prev") {
      if (visiblePos <= 0) return;
      targetIndex = entries[visiblePos - 1].index;
    } else {
      if (visiblePos >= entries.length - 1) return;
      targetIndex = entries[visiblePos + 1].index;
    }
    if (targetIndex === entry.index) return;
    const next = arrayMove(currentScopeLinks, entry.index, targetIndex);
    const message = mode === "top" ? "已置顶该网站" : "网站顺序已保存";
    await saveList(activeScope, next, message);
  };

  const openContextMenu = useCallback((clientX: number, clientY: number, id: string) => {
    if (saving) return;
    setContextMenu({ id, ...getContextMenuPosition(clientX, clientY, 5) });
  }, [saving]);

  const handleDragStart = ({ active }: DragStartEvent) => {
    setContextMenu(null);
    setActiveId(String(active.id));
    const initialRect = active.rect.current.initial;
    setDragOverlaySize(initialRect ? { width: initialRect.width, height: initialRect.height } : null);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    setDragOverlaySize(null);
    if (!over || active.id === over.id || saving) return;
    const fromEntry = entries.find((entry) => entry.id === active.id);
    const toEntry = entries.find((entry) => entry.id === over.id);
    if (!fromEntry || !toEntry || fromEntry.index === toEntry.index) return;
    const next = arrayMove(currentScopeLinks, fromEntry.index, toEntry.index);
    void saveList(activeScope, next, "网站顺序已保存");
  };

  const handleDragCancel = () => {
    setActiveId(null);
    setDragOverlaySize(null);
  };

  const openAddDialog = () => {
    const prefilled: SiteLinkConfig | null = isFilteredCategory
      ? {
        name: "",
        link: "https://",
        iconMode: "icon",
        iconValue: "ri:links-fill",
        iconColor: "#25A7F0",
        category: activeTab,
      }
      : null;
    setEditorState({ mode: "new", initial: prefilled, scope: activeScope });
  };

  const activeEntry = activeId ? entries.find((entry) => entry.id === activeId) : undefined;
  const menuEntryIndex = contextMenu ? entries.findIndex((entry) => entry.id === contextMenu.id) : -1;
  const menuEntry = menuEntryIndex >= 0 ? entries[menuEntryIndex] : undefined;

  const editorInitial = effectiveEditor
    ? effectiveEditor.mode === "edit"
      ? (effectiveEditor.scope === "private" ? orderedPrivate : orderedPublic)[effectiveEditor.index] || null
      : effectiveEditor.initial
    : null;

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={handleDragCancel}>
        <div className="links-carousel" onWheel={handleWheel}>
          <div key={activeTab} ref={trackRef} className={`links-track${activeId !== null ? " is-drag-locked" : ""}`} onScroll={handleScroll}>
            {pages.map((page, pageIndex) => {
              const showAdd = pageIndex === pages.length - 1;
              return (
                <div key={`site-${activeTab}-${pageIndex}`} className="links-page">
                  <SortableContext items={page.map((entry) => entry.id)} strategy={rectSortingStrategy}>
                    <div className="link-all">
                      {page.map((entry) => <SortableSiteLink key={entry.id} {...entry} disabled={saving} onOpenMenu={openContextMenu} />)}
                      {showAdd && (
                        <div className="link-column add-column">
                          <div className="item">
                            <AnimateIcon asChild>
                              <button
                                type="button"
                                className="site-icon cards add-link"
                                disabled={saving}
                                aria-label={isPrivateTab ? "添加私密网站" : "添加网站"}
                                title={isPrivateTab ? "添加私密网站" : "添加网站"}
                                onClick={openAddDialog}
                              >
                                <PlusIcon size={25} />
                              </button>
                            </AnimateIcon>
                            <span className="name">{isPrivateTab ? "添加私密" : "添加网站"}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </SortableContext>
                </div>
              );
            })}
          </div>
          {pages.length > 1 && (
            <div className="links-pagination" role="tablist" aria-label="网站列表分页">
              {pages.map((_, pageIndex) => (
                <button
                  key={`dot-${pageIndex}`}
                  type="button"
                  role="tab"
                  aria-selected={clampedPage === pageIndex}
                  aria-label={`第 ${pageIndex + 1} 页`}
                  className={clampedPage === pageIndex ? "is-active" : undefined}
                  onClick={() => goToPage(pageIndex)}
                />
              ))}
            </div>
          )}
        </div>
        {createPortal(
          <DragOverlay
            adjustScale={false}
            style={{ pointerEvents: "none", transition: "none", willChange: "transform" }}
          >
            {activeEntry ? <SiteLinkDragOverlay item={activeEntry.item} size={dragOverlaySize} /> : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      <LinkManagerDialog
        kind="site"
        open={effectiveEditor !== null}
        saving={saving}
        initial={editorInitial}
        isEditing={effectiveEditor?.mode === "edit"}
        categories={categories}
        initialScope={effectiveEditor?.scope ?? activeScope}
        allowScopeSwitch
        autoFetchFavicon={effectiveEditor?.mode === "new" ? effectiveEditor.autoFetchFavicon : false}
        onClose={closeEditor}
        onSave={submitEditor}
        onDelete={effectiveEditor?.mode === "edit" ? () => void deleteAt(effectiveEditor.scope, effectiveEditor.index) : undefined}
      />
      {contextMenu && menuEntry && (
        <ItemContextMenu
          label={`${menuEntry.item.name}管理菜单`}
          left={contextMenu.left}
          top={contextMenu.top}
          canMovePrev={menuEntryIndex > 0 || (menuEntry.index > 0 && isFilteredCategory)}
          canMoveNext={menuEntryIndex < entries.length - 1}
          onMoveToTop={() => { setContextMenu(null); void moveEntry(menuEntry, "top"); }}
          onMovePrev={() => { setContextMenu(null); void moveEntry(menuEntry, "prev"); }}
          onMoveNext={() => { setContextMenu(null); void moveEntry(menuEntry, "next"); }}
          onClose={closeContextMenu}
          onEdit={() => { setContextMenu(null); setEditorState({ mode: "edit", index: menuEntry.index, scope: activeScope }); }}
          onDelete={() => { setContextMenu(null); void deleteAt(activeScope, menuEntry.index); }}
        />
      )}
    </>
  );
}
