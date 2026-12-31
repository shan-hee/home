const MENU_WIDTH = 156;
const MENU_ITEM_HEIGHT = 35;
const MENU_PADDING = 18;
const VIEWPORT_GAP = 8;

export interface ContextMenuPosition {
  left: number;
  top: number;
}

export const getContextMenuPosition = (clientX: number, clientY: number, itemCount = 2): ContextMenuPosition => {
  const menuHeight = itemCount * MENU_ITEM_HEIGHT + MENU_PADDING;
  return {
    left: Math.max(VIEWPORT_GAP, Math.min(clientX, window.innerWidth - MENU_WIDTH - VIEWPORT_GAP)),
    top: Math.max(VIEWPORT_GAP, Math.min(clientY, window.innerHeight - menuHeight - VIEWPORT_GAP)),
  };
};
