import { ArrowDown, ArrowUp, Delete, EditTwo, ToTop } from "@icon-park/react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { ContextMenuPosition } from "@/utils/contextMenuPosition";
import "@/components/ItemContextMenu.scss";

interface ItemContextMenuProps extends ContextMenuPosition {
  label: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMoveToTop?: () => void;
  onMovePrev?: () => void;
  onMoveNext?: () => void;
  canMovePrev?: boolean;
  canMoveNext?: boolean;
}

export default function ItemContextMenu({
  label,
  left,
  top,
  onClose,
  onEdit,
  onDelete,
  onMoveToTop,
  onMovePrev,
  onMoveNext,
  canMovePrev = true,
  canMoveNext = true,
}: ItemContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const hasReorderActions = Boolean(onMoveToTop || onMovePrev || onMoveNext);

  useEffect(() => {
    const closeOnPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose();
    };
    const closeOnKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", closeOnPointerDown);
    document.addEventListener("keydown", closeOnKeyDown);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", onClose, true);
    const focusFrame = window.requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus());
    return () => {
      document.removeEventListener("pointerdown", closeOnPointerDown);
      document.removeEventListener("keydown", closeOnKeyDown);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", onClose, true);
      window.cancelAnimationFrame(focusFrame);
    };
  }, [onClose]);

  return createPortal(
    <div ref={menuRef} className="item-context-menu" role="menu" aria-label={label} style={{ left, top }} onContextMenu={(event) => event.preventDefault()}>
      {onMoveToTop && (
        <button type="button" role="menuitem" disabled={!canMovePrev} onClick={onMoveToTop}>
          <ToTop theme="outline" size={16} />置顶
        </button>
      )}
      {onMovePrev && (
        <button type="button" role="menuitem" disabled={!canMovePrev} onClick={onMovePrev}>
          <ArrowUp theme="outline" size={16} />前移
        </button>
      )}
      {onMoveNext && (
        <button type="button" role="menuitem" disabled={!canMoveNext} onClick={onMoveNext}>
          <ArrowDown theme="outline" size={16} />后移
        </button>
      )}
      {hasReorderActions && <div className="menu-divider" role="separator" />}
      <button type="button" role="menuitem" onClick={onEdit}><EditTwo theme="outline" size={17} />编辑</button>
      <button type="button" role="menuitem" className="danger" onClick={onDelete}><Delete theme="outline" size={17} />删除</button>
    </div>,
    document.body,
  );
}
