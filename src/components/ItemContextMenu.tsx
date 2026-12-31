import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import {
  AnimateIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUpToLineIcon,
  PencilIcon,
  TrashIcon,
} from "@/components/icons";
import { POPOVER_TRANSITION } from "@/components/motion/presets";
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
    <motion.div
      ref={menuRef}
      className="item-context-menu"
      role="menu"
      aria-label={label}
      style={{ left, top }}
      initial={{ opacity: 0, scale: 0.95, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={POPOVER_TRANSITION}
      onContextMenu={(event) => event.preventDefault()}
    >
      {onMoveToTop && (
        <AnimateIcon asChild>
          <button type="button" role="menuitem" disabled={!canMovePrev} onClick={onMoveToTop}>
            <ArrowUpToLineIcon size={15} />置顶
          </button>
        </AnimateIcon>
      )}
      {onMovePrev && (
        <AnimateIcon asChild>
          <button type="button" role="menuitem" disabled={!canMovePrev} onClick={onMovePrev}>
            <ArrowUpIcon size={15} />前移
          </button>
        </AnimateIcon>
      )}
      {onMoveNext && (
        <AnimateIcon asChild>
          <button type="button" role="menuitem" disabled={!canMoveNext} onClick={onMoveNext}>
            <ArrowDownIcon size={15} />后移
          </button>
        </AnimateIcon>
      )}
      {hasReorderActions && <div className="menu-divider" role="separator" />}
      <AnimateIcon asChild>
        <button type="button" role="menuitem" onClick={onEdit}>
          <PencilIcon size={15} />编辑
        </button>
      </AnimateIcon>
      <AnimateIcon asChild>
        <button type="button" role="menuitem" className="danger" onClick={onDelete}>
          <TrashIcon size={15} />删除
        </button>
      </AnimateIcon>
    </motion.div>,
    document.body,
  );
}
