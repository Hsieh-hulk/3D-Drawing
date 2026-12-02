/** Gap between the settings popover and the window edges. */
const EDGE_PX = 12;
/** Gap between the popover and its trigger. */
const GAP_PX = 8;
/** Above the trigger needs at least this much room; otherwise the popover starts at the bottom of the window. */
const MIN_ABOVE_PX = 240;

export interface PopoverPos {
  /** Distance from the window's bottom edge. */
  bottom: number;
  right: number;
  maxHeight: number;
}

/**
 * Where the settings popover goes: above the trigger (which sits at the bottom of the drawing), right-aligned
 * with it. It is portalled to <body> (the drawing area clips its children), so on a short window it may use
 * the whole height.
 */
export function placePopover(trigger: { top: number; right: number }, win: { width: number; height: number }): PopoverPos {
  const above = trigger.top - GAP_PX - EDGE_PX;
  const fits = above >= MIN_ABOVE_PX;
  return {
    bottom: fits ? win.height - trigger.top + GAP_PX : EDGE_PX,
    right: Math.max(EDGE_PX, win.width - trigger.right),
    maxHeight: fits ? above : Math.max(120, win.height - 2 * EDGE_PX),
  };
}
