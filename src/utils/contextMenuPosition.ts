const MENU_WIDTH = 152;
const MENU_HEIGHT = 86;
const VIEWPORT_GAP = 8;

export interface ContextMenuPosition {
  left: number;
  top: number;
}

export const getContextMenuPosition = (clientX: number, clientY: number): ContextMenuPosition => ({
  left: Math.max(VIEWPORT_GAP, Math.min(clientX, window.innerWidth - MENU_WIDTH - VIEWPORT_GAP)),
  top: Math.max(VIEWPORT_GAP, Math.min(clientY, window.innerHeight - MENU_HEIGHT - VIEWPORT_GAP)),
});
