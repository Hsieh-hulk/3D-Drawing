import { coordsValue, findPoint, vectorEndpoints, type Scene } from '../model/scene';
import type { ViewSettings } from '../model/types';
import { projectToDrawing, type AxisBounds } from '../projection/project';
import type { Drawing, ViewCamera } from '../projection/types';
import { paintedBounds, type Painter, type PxTransform, type RenderStyle } from '../render2d/paint';

export type ExportFormat = 'png' | 'pdf';

export interface ExportOptions {
  format: ExportFormat;
  pngScale: 1 | 2 | 4;
  transparent: boolean;
  showAxes: boolean;
  showGrid: boolean;
  showTickLabels: boolean;
  showHiddenLines: boolean;
  lineScale: number;
  fontScale: number;
  /** End each axis (and the grid) just beyond the objects: shorter for small figures, longer for far ones. */
  fitAxes: boolean;
  /** Coordinates next to point names; omitted = same as on screen. */
  showPointCoords?: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  format: 'png',
  pngScale: 2,
  transparent: true,
  showAxes: true,
  showGrid: false,
  showTickLabels: true,
  showHiddenLines: true,
  lineScale: 1,
  fontScale: 1,
  fitAxes: true,
};

/**
 * Integer [min, max] per axis containing every object plus one unit; an empty side keeps a short stub
 * (-1 below zero, 2 above).
 */
export function fittedAxisBounds(scene: Scene, viewRange: number): AxisBounds {
  const lo = [0, 0, 0];
  const hi = [0, 0, 0];
  let hasEquation = false;
  const grow = (p: readonly number[]) => {
    p.forEach((v, i) => {
      lo[i] = Math.min(lo[i], v);
      hi[i] = Math.max(hi[i], v);
    });
  };
  // Segments, planes and solids are drawn from their points even when those points are hidden.
  const growIds = (ids: readonly string[]) => {
    for (const id of ids) {
      const p = findPoint(scene, id);
      if (p) grow(coordsValue(p.coords));
    }
  };
  for (const o of scene.objects) {
    if (!o.visible) continue;
    // A curve or surface fills the whole axis box, so shrinking the range would clip or drop it.
    if (o.kind === 'equation') hasEquation = true;
    if (o.kind === 'point') grow(coordsValue(o.coords));
    if (o.kind === 'segment') growIds([o.a, o.b]);
    if (o.kind === 'plane') growIds(o.pointIds);
    if (o.kind === 'solid') growIds(o.vertexIds);
    if (o.kind === 'vector') {
      const e = vectorEndpoints(scene, o);
      if (e) {
        grow(e.start);
        grow(e.end);
      }
    }
  }
  const bounds = (i: number): [number, number] => {
    const min = Math.floor(lo[i] + 1e-9) - 1;
    const max = Math.max(2, Math.ceil(hi[i] - 1e-9) + 1);
    return hasEquation ? [Math.min(min, -viewRange), Math.max(max, viewRange)] : [min, max];
  };
  return [bounds(0), bounds(1), bounds(2)];
}

/** Everything a backend needs to paint one export, in output pixels (CSS px at 1×). */
export interface ExportFrame {
  width: number;
  height: number;
  transform: PxTransform;
  drawing: Drawing;
  style: RenderStyle;
}

const MARGIN_PX = 16;

/**
 * Re-projects the scene with the export toggles (selection never exported) and crops the page to the
 * painted content plus a margin.
 */
export function buildExportFrame(
  scene: Scene,
  cam: ViewCamera,
  view: ViewSettings,
  opts: ExportOptions,
  pxPerUnit: number,
  measure: Painter['measure'],
): ExportFrame {
  const exportView: ViewSettings = {
    ...view,
    showAxes: opts.showAxes,
    showGrid: opts.showGrid,
    showTickLabels: opts.showTickLabels,
    showHiddenLines: opts.showHiddenLines,
    showPointCoords: opts.showPointCoords ?? view.showPointCoords,
  };
  const axisBounds = opts.fitAxes ? fittedAxisBounds(scene, view.axisRange) : undefined;
  const drawing = projectToDrawing(scene, cam, { view: exportView, selectedId: null, axisBounds });
  const style: RenderStyle = { showHiddenLines: opts.showHiddenLines, lineScale: opts.lineScale, fontScale: opts.fontScale };

  const provisional: PxTransform = { scale: pxPerUnit, origin: [0, 0], cx: 0, cy: 0 };
  const box = paintedBounds(measure, drawing, provisional, style);
  const width = Math.ceil(box.maxX - box.minX + 2 * MARGIN_PX);
  const height = Math.ceil(box.maxY - box.minY + 2 * MARGIN_PX);
  return {
    width,
    height,
    transform: { scale: pxPerUnit, origin: [0, 0], cx: MARGIN_PX - box.minX, cy: MARGIN_PX - box.minY },
    drawing,
    style,
  };
}

/** Longest PNG side browsers reliably allocate; larger requests are scaled down. */
export const MAX_PNG_SIDE = 8192;

/** The PNG scale actually used for a frame: the requested one, reduced to respect MAX_PNG_SIDE. */
export function effectivePngScale(frame: Pick<ExportFrame, 'width' | 'height'>, scale: number): number {
  return Math.min(scale, MAX_PNG_SIDE / Math.max(frame.width, frame.height));
}

/** Pixel size of the PNG that renderFrameToCanvas produces (shown in the dialog, so both always agree). */
export function pngSize(
  frame: Pick<ExportFrame, 'width' | 'height'>,
  scale: number,
): { width: number; height: number; limited: boolean } {
  const k = effectivePngScale(frame, scale);
  return { width: Math.max(1, Math.round(frame.width * k)), height: Math.max(1, Math.round(frame.height * k)), limited: k < scale };
}

export function exportFileName(format: ExportFormat, now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  // Seconds keep two exports made within the same minute from getting the same name.
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `空間向量繪圖_${stamp}.${format}`;
}
