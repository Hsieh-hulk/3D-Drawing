export const PANEL_MIN_PX = 280;
export const PANEL_MAX_PX = 560;
/** The drawing keeps at least this much width next to the panel. */
export const STAGE_MIN_PX = 360;
/** Width of the navigation rail left of the panel (--rail-w in styles.css). */
export const RAIL_PX = 80;

/** Keeps the panel between its minimum and maximum, and never so wide that the drawing is squeezed out. */
export function clampPanelWidth(width: number, windowWidth: number): number {
  const max = Math.max(PANEL_MIN_PX, Math.min(PANEL_MAX_PX, windowWidth - STAGE_MIN_PX - RAIL_PX));
  const w = Number.isFinite(width) ? width : PANEL_MIN_PX;
  return Math.round(Math.min(max, Math.max(PANEL_MIN_PX, w)));
}

/** A stored width (text) or null when absent / not a number. */
export function parseStoredWidth(raw: string | null): number | null {
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}
