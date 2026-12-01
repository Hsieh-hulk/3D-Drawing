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
 * and gets a 20% margin (plus `pad` for labels). `offsetPx` is where the box centre should land, measured from the screen centre
 * (x right, y down).
 */
export function fitPlan(
  box: { minX: number; maxX: number; minY: number; maxY: number },
  width: number,
  height: number,
  insets: Insets,
  /** Room kept around the points for their labels (px each side); capped at 22% of the screen so it never swallows it. */
  pad: { x: number; y: number } = { x: 0, y: 0 },
): { scaleNeeded: number; offsetPx: [number, number] } {
  const padX = Math.min(pad.x, width * 0.22);
  const padY = Math.min(pad.y, height * 0.22);
  const availW = Math.max(width - insets.left - insets.right - 2 * padX, 1);
  const availH = Math.max(height - insets.top - insets.bottom - 2 * padY, 1);
  const w = Math.max(box.maxX - box.minX, 2) * 1.2;
  const h = Math.max(box.maxY - box.minY, 2) * 1.2;
  return {
    scaleNeeded: Math.min(availW / w, availH / h),
    offsetPx: [(insets.left - insets.right) / 2, (insets.top - insets.bottom) / 2],
  };
}
