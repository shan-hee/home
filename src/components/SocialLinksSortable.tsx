import { DndContext, DragOverlay, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, horizontalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useCallback, useMemo, useState } from "react";
import type { KeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import DynamicIcon from "@/components/DynamicIcon";
import ItemContextMenu from "@/components/ItemContextMenu";
import LinkManagerDialog from "@/components/LinkManagerDialog";
import useDragCursorLock from "@/composables/useDragCursorLock";
import useLongPressContextMenu from "@/composables/useLongPressContextMenu";
import { ApiClientError } from "@/services/apiClient";
import { saveSiteContentSection } from "@/services/siteContentEditor";
import { useSiteContentStore } from "@/stores/siteContent";
import type { SocialLinkConfig } from "@/typings/siteContent";
import { toast } from "@/ui/toast";
import { getContextMenuPosition, type ContextMenuPosition } from "@/utils/contextMenuPosition";
import NavigationSafePointerSensor, { NAVIGATION_SAFE_POINTER_SENSOR_OPTIONS } from "@/utils/NavigationSafePointerSensor";

interface SocialLinkEntry {
  id: string;
  item: SocialLinkConfig;
  index: number;
}

interface SocialContextMenu extends ContextMenuPosition {
  id: string;
}

interface DragOverlaySize {
  width: number;
  height: number;
}

const socialLinkIdentity = (item: SocialLinkConfig) => JSON.stringify([item.name, item.icon, item.url]);

const saveErrorMessage = (reason: unknown) => {
  if (reason instanceof ApiClientError && reason.status === 409) return "社交方式已在其它页面更新，请重试";
  return reason instanceof ApiClientError ? reason.message : "保存失败，请稍后再试";
};

interface SortableSocialLinkProps extends SocialLinkEntry {
  disabled: boolean;
  onOpenMenu: (clientX: number, clientY: number, id: string) => void;
}

function SortableSocialLink({ id, item, disabled, onOpenMenu }: SortableSocialLinkProps) {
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
      className={`social-item${isDragging ? " is-dragging" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <a
        ref={setActivatorNodeRef}
        href={item.url}
        draggable={false}
        aria-label={item.name}
        title={item.name}
        onContextMenu={openContextMenu}
        onKeyDown={openContextMenuFromKeyboard}
        onPointerDown={startPointerInteraction}
        onPointerMove={longPress.onPointerMove}
        onPointerUp={longPress.onPointerUp}
        onPointerCancel={longPress.onPointerCancel}
        onClickCapture={longPress.onClickCapture}
      >
        <DynamicIcon className="icon" code={item.icon} size={24} />
      </a>
    </div>
  );
}

export default function SocialLinksSortable({ links }: { links: SocialLinkConfig[] }) {
  const [optimistic, setOptimistic] = useState<{ base: SocialLinkConfig[]; list: SocialLinkConfig[] } | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | "new" | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragOverlaySize, setDragOverlaySize] = useState<DragOverlaySize | null>(null);
  const [contextMenu, setContextMenu] = useState<SocialContextMenu | null>(null);
  const [saving, setSaving] = useState(false);
  const sensors = useSensors(useSensor(NavigationSafePointerSensor, NAVIGATION_SAFE_POINTER_SENSOR_OPTIONS));
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  useDragCursorLock(activeId !== null);

  const orderedLinks = optimistic && optimistic.base === links ? optimistic.list : links;

  const entries = useMemo<SocialLinkEntry[]>(() => {
    const occurrences = new Map<string, number>();
    return orderedLinks.map((item, index) => {
      const identity = socialLinkIdentity(item);
      const occurrence = occurrences.get(identity) || 0;
      occurrences.set(identity, occurrence + 1);
      return { id: `${identity}#${occurrence}`, item, index };
    });
  }, [orderedLinks]);

  const saveList = async (next: SocialLinkConfig[], successMessage: string) => {
    setSaving(true);
    setOptimistic({ base: links, list: next });
    try {
      const saved = await saveSiteContentSection("socialLinks", next);
      setOptimistic({ base: useSiteContentStore.getState().snapshot.sections.socialLinks, list: saved });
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

  const submitEditor = async (value: SocialLinkConfig) => {
    if (editingIndex === null || saving) return false;
    const next = editingIndex === "new"
      ? [...orderedLinks, value]
      : orderedLinks.map((item, index) => index === editingIndex ? value : item);
    const saved = await saveList(next, editingIndex === "new" ? "社交方式已添加" : "社交方式已更新");
    if (saved) setEditingIndex(null);
    return saved;
  };

  const deleteAt = async (index: number) => {
    if (saving || !orderedLinks[index]) return;
    const next = orderedLinks.filter((_, itemIndex) => itemIndex !== index);
    const saved = await saveList(next, "社交方式已删除");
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
    void saveList(next, "社交方式顺序已保存");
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
        <SortableContext items={entries.map((entry) => entry.id)} strategy={horizontalListSortingStrategy}>
          <div className="link">
            {entries.map((entry) => (
              <SortableSocialLink
                key={entry.id}
                {...entry}
                disabled={saving}
                onOpenMenu={openContextMenu}
              />
            ))}
            <button type="button" className="add-social" aria-label="添加社交方式" title="添加社交方式" disabled={saving} onClick={() => setEditingIndex("new")}><DynamicIcon code="ri:add-circle-line" size={24} /></button>
          </div>
        </SortableContext>
        {createPortal(
          <DragOverlay
            adjustScale={false}
            style={{ pointerEvents: "none", transition: "none", willChange: "transform" }}
          >
            {activeEntry ? <div className="social-drag-overlay" style={dragOverlaySize || undefined}><DynamicIcon className="icon" code={activeEntry.item.icon} size={24} /></div> : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      <LinkManagerDialog
        kind="social"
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
