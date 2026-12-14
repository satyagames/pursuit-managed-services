// Where an open list or calendar is drawn (Prompt 58; admin/ui/floating.ts measures the field, the popover and the window, and this decides).
// Under the field with its left edge on the field's, 4 px away; over the field when there is no room under it and more over it; never past
// an edge of the window (8 px kept), and never taller than the room on its side, so a long list scrolls inside itself. Plain JS with no DOM.

/**
 * @param {{ anchor: { top: number, bottom: number, left: number, right: number }, size: { width: number, height: number },
 *   viewport: { width: number, height: number }, gap?: number, margin?: number }} input
 * @returns {{ top: number, left: number, maxHeight: number, up: boolean }}
 */
export function placePopover({ anchor, size, viewport, gap = 4, margin = 8 }) {
  const below = viewport.height - margin - (anchor.bottom + gap);
  const above = anchor.top - gap - margin;
  const up = size.height > below && above > below;
  const maxHeight = Math.max(0, up ? above : below);
  const height = Math.min(size.height, maxHeight);
  const top = up ? anchor.top - gap - height : anchor.bottom + gap;
  const left = Math.max(margin, Math.min(anchor.left, viewport.width - size.width - margin));
  return { top, left, maxHeight, up };
}
