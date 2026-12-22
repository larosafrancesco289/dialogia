// Module: ui/menuPlacement
// Responsibility: Where a menu opens beside the button that opened it.

export type MenuPlacement = { left: number; top: number; side: 'above' | 'below' };

type Size = { width: number; height: number };

/** The gap between a menu and its button, and the least left at a window's edge. */
const MARGIN = 8;

/**
 * Under the button, from its left edge; above when only that has room, or when neither
 * side does and above has more. Never past the window's edges.
 */
export function placeMenu(
  button: Pick<DOMRect, 'left' | 'top' | 'bottom'>,
  menu: Size,
  view: Size,
): MenuPlacement {
  const above = button.top - MARGIN * 2;
  const below = view.height - button.bottom - MARGIN * 2;
  const fitsBelow = menu.height <= below;
  const side = fitsBelow || (menu.height > above && below >= above) ? 'below' : 'above';
  const top = side === 'below' ? button.bottom + MARGIN : button.top - MARGIN - menu.height;
  const clamp = (value: number, size: number, room: number) =>
    Math.round(Math.max(MARGIN, Math.min(value, room - size - MARGIN)));
  return {
    side,
    left: clamp(button.left, menu.width, view.width),
    top: clamp(top, menu.height, view.height),
  };
}
