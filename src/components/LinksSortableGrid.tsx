import { AddOne } from "@icon-park/react";
import { DndContext, DragOverlay, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useCallback, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, WheelEvent } from "react";
import { createPortal } from "react-dom";
import ItemContextMenu from "@/components/ItemContextMenu";
import LinkManagerDialog from "@/components/LinkManagerDialog";
import SiteLinkIcon from "@/components/SiteLinkIcon";
import useDragCursorLock from "@/composables/useDragCursorLock";
import useLongPressContextMenu from "@/composables/useLongPressContextMenu";
import { ApiClientError } from "@/services/apiClient";
import { saveSiteContentSection } from "@/services/siteContentEditor";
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

const siteLinkIdentity = (item: SiteLinkConfig) => JSON.stringify([
  item.name,
  item.link,
  item.iconMode,
  item.iconValue,
  item.iconColor,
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
          title={item.name}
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

export default function LinksSortableGrid({ links }: { links: SiteLinkConfig[] }) {
  const [optimistic, setOptimistic] = useState<{ base: SiteLinkConfig[]; list: SiteLinkConfig[] } | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | "new" | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragOverlaySize, setDragOverlaySize] = useState<DragOverlaySize | null>(null);
  const [contextMenu, setContextMenu] = useState<LinkContextMenu | null>(null);
  const [saving, setSaving] = useState(false);
  const [activePage, setActivePage] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const wheelLockRef = useRef(0);
  const sensors = useSensors(useSensor(NavigationSafePointerSensor, NAVIGATION_SAFE_POINTER_SENSOR_OPTIONS));
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  useDragCursorLock(activeId !== null);

  const orderedLinks = optimistic && optimistic.base === links ? optimistic.list : links;

  const entries = useMemo<SiteLinkEntry[]>(() => {
    const occurrences = new Map<string, number>();
    return orderedLinks.map((item, index) => {
      const identity = siteLinkIdentity(item);
      const occurrence = occurrences.get(identity) || 0;
      occurrences.set(identity, occurrence + 1);
      return { id: `${identity}#${occurrence}`, item, index };
    });
  }, [orderedLinks]);

  const pages = useMemo(() => {
    const slots = entries.length + 1;
    const result: SiteLinkEntry[][] = [];
    const count = Math.max(1, Math.ceil(slots / PAGE_SIZE));
    for (let pageIndex = 0; pageIndex < count; pageIndex += 1) {
      result.push(entries.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE));
    }
    return result;
  }, [entries]);

  const clampedPage = Math.min(activePage, pages.length - 1);

  const goToPage = useCallback((nextPage: number) => {
    const track = trackRef.current;
    if (!track) return;
    const target = Math.max(0, Math.min(pages.length - 1, nextPage));
    const pageEl = track.children.item(target) as HTMLElement | null;
    if (pageEl) {
      track.scrollTo({ left: pageEl.offsetLeft, behavior: "smooth" });
      setActivePage(target);
    }
  }, [pages.length]);

  const handleScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || pages.length <= 1) return;
    const step = track.clientWidth + 40;
    if (step <= 0) return;
    const next = Math.max(0, Math.min(pages.length - 1, Math.round(track.scrollLeft / step)));
    setActivePage(next);
  }, [pages.length]);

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

  const saveList = async (next: SiteLinkConfig[], successMessage: string) => {
    setSaving(true);
    setOptimistic({ base: links, list: next });
    try {
      const saved = await saveSiteContentSection("siteLinks", next);
      setOptimistic({ base: useSiteContentStore.getState().snapshot.sections.siteLinks, list: saved });
      toast.success(successMessage);
      return true;
    } catch (reason) {
      setOptimistic(null);
      toast.error(saveErrorMessage(reason));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const submitEditor = async (value: SiteLinkConfig) => {
    if (editingIndex === null || saving) return false;
    const next = editingIndex === "new"
      ? [...orderedLinks, value]
      : orderedLinks.map((item, index) => index === editingIndex ? value : item);
    const saved = await saveList(next, editingIndex === "new" ? "网站已添加" : "网站已更新");
    if (saved) setEditingIndex(null);
    return saved;
  };

  const deleteAt = async (index: number) => {
    if (saving || !orderedLinks[index]) return;
    const next = orderedLinks.filter((_, itemIndex) => itemIndex !== index);
    const saved = await saveList(next, "网站已删除");
    if (saved && editingIndex === index) setEditingIndex(null);
  };

  const openContextMenu = useCallback((clientX: number, clientY: number, id: string) => {
    if (saving) return;
    setContextMenu({ id, ...getContextMenuPosition(clientX, clientY) });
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
    const from = entries.findIndex((entry) => entry.id === active.id);
    const to = entries.findIndex((entry) => entry.id === over.id);
    if (from < 0 || to < 0) return;
    const next = arrayMove(orderedLinks, from, to);
    void saveList(next, "网站顺序已保存");
  };

  const handleDragCancel = () => {
    setActiveId(null);
    setDragOverlaySize(null);
  };

  const activeEntry = activeId ? entries.find((entry) => entry.id === activeId) : undefined;
  const menuEntry = contextMenu ? entries.find((entry) => entry.id === contextMenu.id) : undefined;

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={handleDragCancel}>
        <div className="links-carousel" onWheel={handleWheel}>
          <div ref={trackRef} className={`links-track${activeId !== null ? " is-drag-locked" : ""}`} onScroll={handleScroll}>
            {pages.map((page, pageIndex) => {
              const showAdd = pageIndex === pages.length - 1;
              return (
                <div key={`site-${pageIndex}`} className="links-page">
                  <SortableContext items={page.map((entry) => entry.id)} strategy={rectSortingStrategy}>
                    <div className="link-all">
                      {page.map((entry) => <SortableSiteLink key={entry.id} {...entry} disabled={saving} onOpenMenu={openContextMenu} />)}
                      {showAdd && (
                        <div className="link-column add-column">
                          <div className="item">
                            <button
                              type="button"
                              className="site-icon cards add-link"
                              disabled={saving}
                              aria-label="添加网站"
                              title="添加网站"
                              onClick={() => setEditingIndex("new")}
                            >
                              <AddOne theme="outline" size={29} />
                            </button>
                            <span className="name">添加网站</span>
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
        open={editingIndex !== null}
        saving={saving}
        initial={typeof editingIndex === "number" ? orderedLinks[editingIndex] || null : null}
        onClose={() => setEditingIndex(null)}
        onSave={submitEditor}
        onDelete={typeof editingIndex === "number" ? () => void deleteAt(editingIndex) : undefined}
      />
      {contextMenu && menuEntry && (
        <ItemContextMenu
          label={`${menuEntry.item.name}管理菜单`}
          left={contextMenu.left}
          top={contextMenu.top}
          onClose={closeContextMenu}
          onEdit={() => { setContextMenu(null); setEditingIndex(menuEntry.index); }}
          onDelete={() => { setContextMenu(null); void deleteAt(menuEntry.index); }}
        />
      )}
    </>
  );
}
