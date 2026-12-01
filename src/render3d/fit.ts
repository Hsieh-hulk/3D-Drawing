export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Zoom factor and centre offset that fit a drawing-space box (units) into the free part of the screen,
 * i.e. the screen minus the floating toolbars/hint (`insets`, px). The box is at least 2 units wide/tall
 * and gets a 20% margin. `offsetPx` is where the box centre should land, measured from the screen centre
 * (x right, y down).
 */
export function fitPlan(
  box: { minX: number; maxX: number; minY: number; maxY: number },
  width: number,
  height: number,
  insets: Insets,
): { scaleNeeded: number; offsetPx: [number, number] } {
  const availW = Math.max(width - insets.left - insets.right, 1);
  const availH = Math.max(height - insets.top - insets.bottom, 1);
  const w = Math.max(box.maxX - box.minX, 2) * 1.2;
  const h = Math.max(box.maxY - box.minY, 2) * 1.2;
  return {
    scaleNeeded: Math.min(availW / w, availH / h),
    offsetPx: [(insets.left - insets.right) / 2, (insets.top - insets.bottom) / 2],
  };
}
