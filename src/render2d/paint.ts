import type { ArrowPrim, Drawing, LabelPrim, LinePrim, PointPrim, PolygonPrim, Pt2, TickPrim } from '../projection/types';

/**
 * Backend-neutral painting. The layering, sizes and label layout live here once; the canvas (screen + PNG),
 * PDF backends only implement these few primitives, so every output looks the same.
 */

export interface FontSpec {
  /** CSS font-family list (canvas). */
  family: string;
  /** Generic class, used by the PDF backend to pick a standard font. */
  generic: 'serif' | 'sans';
  size: number;
  italic: boolean;
  weight: number;
}

export interface StrokeSpec {
  color: string;
  width: number;
  dash: number[];
  alpha: number;
}

export interface Painter {
  line(a: Pt2, b: Pt2, s: StrokeSpec): void;
  /** Fills `pts` (and any `more` rings) as one path, so translucent overlaps are not blended twice. */
  polygon(pts: Pt2[], color: string, alpha: number, more?: Pt2[][]): void;
  circle(c: Pt2, r: number, fill: string | null, stroke: { color: string; width: number } | null, alpha: number): void;
  /** Draws text with its left edge at x and its vertical centre at yMid. `halo` adds a white outline. */
  text(str: string, x: number, yMid: number, font: FontSpec, color: string, halo: boolean): void;
  measure(str: string, font: FontSpec): number;
}

/** Maps drawing space (world units, y up) to output pixels (y down). */
export interface PxTransform {
  scale: number;
  /** Drawing-space point that lands on (cx, cy). */
  origin: Pt2;
  cx: number;
  cy: number;
}

export interface RenderStyle {
  showHiddenLines: boolean;
  /** Multiplies every stroke width (export can thicken lines for handwriting notes). */
  lineScale: number;
  /** Multiplies every font size. */
  fontScale: number;
}

export const DEFAULT_STYLE: RenderStyle = { showHiddenLines: true, lineScale: 1, fontScale: 1 };
export const SELECT_COLOR = '#2f6fd6';

const SERIF = '"Times New Roman", "Cambria Math", "STIX Two Math", serif';
const UI_FONT_FALLBACK =
  '"Segoe UI", -apple-system, "PingFang TC", "Microsoft JhengHei UI", "Microsoft JhengHei", "Noto Sans TC", system-ui, sans-serif';
let cachedUiFont: string | null = null;

/** Single UI sans-serif stack read once from CSS `--font-ui` (falls back in headless/test runs). */
export function uiFontFamily(): string {
  if (cachedUiFont) return cachedUiFont;
  if (typeof document !== 'undefined' && typeof getComputedStyle === 'function') {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim();
    if (v) return (cachedUiFont = v);
  }
  return UI_FONT_FALLBACK;
}

const LINE_WIDTH: Record<LinePrim['role'], number> = {
  grid: 1,
  axis: 1.4,
  'plane-edge': 1.4,
  edge: 2,
  segment: 2,
  vector: 2.5,
  guide: 1,
};

const LABEL_FONTS: Record<LabelPrim['style'], Omit<FontSpec, 'size'> & { size: number }> = {
  point: { family: SERIF, generic: 'serif', size: 19, italic: true, weight: 600 },
  vector: { family: SERIF, generic: 'serif', size: 18, italic: true, weight: 600 },
  axis: { family: SERIF, generic: 'serif', size: 20, italic: true, weight: 600 },
  origin: { family: SERIF, generic: 'serif', size: 16, italic: true, weight: 400 },
  tick: { family: UI_FONT_FALLBACK, generic: 'sans', size: 13, italic: false, weight: 400 },
};

export function labelFont(style: LabelPrim['style'], fontScale: number): FontSpec {
  const f = LABEL_FONTS[style];
  return { ...f, family: f.generic === 'sans' ? uiFontFamily() : f.family, size: f.size * fontScale };
}

export function subFont(fontScale: number): FontSpec {
  return { family: uiFontFamily(), generic: 'sans', size: 13 * fontScale, italic: false, weight: 400 };
}

export function cssFont(f: FontSpec): string {
  return `${f.italic ? 'italic ' : ''}${f.weight} ${f.size}px ${f.family}`;
}

const lineWidthOf = (l: LinePrim, k: number) => (LINE_WIDTH[l.role] + (l.selected ? 1.5 : 0)) * k;
const dashOf = (l: LinePrim, k: number) => (l.role === 'guide' ? [3 * k, 3 * k] : [6 * k, 4 * k]);

export function toPx(t: PxTransform, p: Pt2): Pt2 {
  return [t.cx + (p[0] - t.origin[0]) * t.scale, t.cy - (p[1] - t.origin[1]) * t.scale];
}

/** Pulls the `b` end back by `trim` px, unless the line is too short to trim safely. */
export function trimmed(a: Pt2, b: Pt2, trim = 0): [Pt2, Pt2] {
  if (!trim) return [a, b];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < trim * 1.5) return [a, b];
  const k = (len - trim) / len;
  return [a, [a[0] + dx * k, a[1] + dy * k]];
}

/** Arrowhead triangle in px (y down). `dir` is in drawing space (y up). */
export function arrowPolygon(tip: Pt2, dir: Pt2, role: ArrowPrim['role'], selected: boolean, k: number): Pt2[] {
  const grow = selected ? 1.15 : 1;
  const len = (role === 'vector' ? 13 : 10) * k * grow;
  const half = (role === 'vector' ? 5 : 3.8) * k * grow;
  const ux = dir[0];
  const uy = -dir[1];
  const bx = tip[0] - ux * len;
  const by = tip[1] - uy * len;
  return [tip, [bx - uy * half, by + ux * half], [bx + uy * half, by - ux * half]];
}

export interface LabelLayout {
  /** Left edge of the whole label and its vertical centre, in px. */
  left: number;
  y: number;
  mainWidth: number;
  totalWidth: number;
  height: number;
}

export function layoutLabel(measure: Painter['measure'], l: LabelPrim, at: Pt2, fontScale: number): LabelLayout {
  const main = labelFont(l.style, fontScale);
  const mainWidth = measure(l.text, main);
  const subWidth = l.sub ? measure(l.sub, subFont(fontScale)) + 2 * fontScale : 0;
  const totalWidth = mainWidth + subWidth;
  const ox = l.offsetPx[0] * fontScale;
  const oy = l.offsetPx[1] * fontScale;
  const len = Math.hypot(ox, oy) || 1;
  // Wide labels (with coordinates) are pushed further out horizontally so they never cover the point.
  const extra = l.sub ? Math.abs(ox / len) * (totalWidth / 2 - mainWidth / 2) : 0;
  const cx = at[0] + ox + (ox / len) * extra;
  return { left: cx - totalWidth / 2, y: at[1] - oy, mainWidth, totalWidth, height: main.size * 1.25 };
}

/** Paints a drawing with the shared layering rules. */
export function paintDrawing(p: Painter, drawing: Drawing, t: PxTransform, style: RenderStyle): void {
  const k = style.lineScale;
  const px = (q: Pt2) => toPx(t, q);
  const lines = drawing.prims.filter((q): q is LinePrim => q.type === 'line');
  const polys = drawing.prims.filter((q): q is PolygonPrim => q.type === 'polygon').sort((a, b) => b.depth - a.depth);

  // 1. grid
  for (const l of lines) if (l.role === 'grid') p.line(px(l.a), px(l.b), { color: l.color, width: lineWidthOf(l, k), dash: [], alpha: 1 });

  // 2. translucent planes, far to near
  for (const poly of polys) p.polygon(poly.pts.map(px), poly.color, poly.opacity, poly.more?.map((r) => r.map(px)));

  // 3. hidden (dashed) lines and guides
  for (const l of lines) {
    if (l.role === 'grid' || !l.hidden) continue;
    if (!style.showHiddenLines && l.role !== 'guide') continue;
    const [a, b] = trimmed(px(l.a), px(l.b), l.trimEndPx);
    const guide = l.role === 'guide';
    p.line(a, b, { color: l.color, width: lineWidthOf(l, k) * (guide ? 1 : 0.85), dash: dashOf(l, k), alpha: guide ? 0.9 : 0.85 });
  }

  // 4. selection halos, then visible lines by role
  for (const l of lines) {
    if (l.role === 'grid' || l.hidden || !l.selected) continue;
    const [a, b] = trimmed(px(l.a), px(l.b), l.trimEndPx);
    p.line(a, b, { color: SELECT_COLOR, width: lineWidthOf(l, k) + 6, dash: [], alpha: 0.22 });
  }
  for (const role of ['axis', 'plane-edge', 'edge', 'segment', 'vector'] as const) {
    for (const l of lines) {
      if (l.role !== role || l.hidden) continue;
      const [a, b] = trimmed(px(l.a), px(l.b), l.trimEndPx);
      p.line(a, b, { color: l.color, width: lineWidthOf(l, k), dash: [], alpha: 1 });
    }
  }

  // 5. axis ticks
  for (const tk of drawing.prims.filter((q): q is TickPrim => q.type === 'tick')) {
    const [x, y] = px(tk.p);
    const dx = tk.across[0] * 4 * k;
    const dy = -tk.across[1] * 4 * k;
    p.line([x - dx, y - dy], [x + dx, y + dy], { color: tk.color, width: 1.2 * k, dash: [], alpha: 1 });
  }

  // 6. arrowheads
  for (const a of drawing.prims.filter((q): q is ArrowPrim => q.type === 'arrow')) {
    if (a.hidden && !style.showHiddenLines) continue;
    p.polygon(arrowPolygon(px(a.tip), a.dir, a.role, a.selected ?? false, k), a.color, a.hidden ? 0.55 : 1);
  }

  // 7. points (hidden points are hollow)
  for (const pt of drawing.prims.filter((q): q is PointPrim => q.type === 'point')) {
    const c = px(pt.p);
    const r = (pt.selected ? 5 : 3.5) * k;
    if (pt.selected) p.circle(c, r + 5, SELECT_COLOR, null, 0.2);
    if (pt.hidden) p.circle(c, r, '#ffffff', { color: pt.color, width: 1.5 * k }, 1);
    else p.circle(c, r, pt.color, null, 1);
  }

  // 8. labels
  for (const { l, at } of placeLabels(p.measure.bind(p), drawing, px, style.fontScale)) paintLabel(p, l, at, style.fontScale);
}

type Box = { minX: number; minY: number; maxX: number; maxY: number };
const boxesOverlap = (a: Box, b: Box) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;

function labelBox(measure: Painter['measure'], l: LabelPrim, at: Pt2, fs: number): Box {
  const lay = layoutLabel(measure, l, at, fs);
  return { minX: lay.left, maxX: lay.left + lay.totalWidth, minY: lay.y - lay.height / 2, maxY: lay.y + lay.height / 2 };
}

/** Clear space kept between a tick number and a point or its label, in px. */
const TICK_CLEARANCE_PX = 4;

const growBox = (b: Box, m: number): Box => ({ minX: b.minX - m, minY: b.minY - m, maxX: b.maxX + m, maxY: b.maxY + m });

/** True when segment ab crosses (or lies inside) box b. Liang–Barsky clipping. */
function segmentHitsBox(a: Pt2, c: Pt2, b: Box): boolean {
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, a[0] - b.minX],
    [dx, b.maxX - a[0]],
    [-dy, a[1] - b.minY],
    [dy, b.maxY - a[1]],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
}

/** Convex hull (Andrew's monotone chain), counter-clockwise in a y-down frame; fewer than 3 points → []. */
function convexHull(pts: Pt2[]): Pt2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return [];
  const cross = (o: Pt2, a: Pt2, b: Pt2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Pt2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  return hull.length >= 3 ? hull : [];
}

/** Strictly inside a convex polygon given by `convexHull` (points on its edge are outside). */
function insideHull(hull: Pt2[], q: Pt2): boolean {
  if (hull.length < 3) return false;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) <= 1e-9) return false;
  }
  return true;
}

/** Point labels closer than this (px) are the same spot on screen, e.g. A under E in a top view. */
const COINCIDENT_PX = 1.5;

/** Point labels sharing a screen position become one "E / A" label (first label's offset), in drawing order. */
function mergeCoincidentPointLabels(labels: LabelPrim[], px: (q: Pt2) => Pt2): LabelPrim[] {
  const out: LabelPrim[] = [];
  const anchors: Pt2[] = [];
  for (const l of labels) {
    if (l.style !== 'point' || l.custom) {
      out.push(l);
      continue;
    }
    const at = px(l.p);
    const i = out.findIndex((q, k) => q.style === 'point' && !q.custom && Math.hypot(anchors[k][0] - at[0], anchors[k][1] - at[1]) < COINCIDENT_PX);
    if (i >= 0) {
      if (!out[i].text.split(' / ').includes(l.text)) out[i] = { ...out[i], text: `${out[i].text} / ${l.text}` };
    } else {
      out.push(l);
    }
    anchors[i >= 0 ? i : out.length - 1] = i >= 0 ? anchors[i] : at;
  }
  return out;
}

/**
 * Light label layout so dense figures stay readable:
 * - point labels try a few positions around their point, avoiding other labels, other points and the axes
 *   (when every position collides, the one with the fewest collisions wins);
 * - axis tick numbers (or "O") are dropped when they would sit under or right next to a point or its label,
 *   e.g. B(2, 0, 0) on the x-axis tick "2" or a vertex at the origin;
 * - tick numbers inside a solid (the hull of its edges) are dropped so they never read as part of it.
 */
export function placeLabels(measure: Painter['measure'], drawing: Drawing, px: (q: Pt2) => Pt2, fs: number): { l: LabelPrim; at: Pt2 }[] {
  const labels = mergeCoincidentPointLabels(
    drawing.prims.filter((q): q is LabelPrim => q.type === 'label'),
    px,
  );
  const pointPx = drawing.prims.filter((q): q is PointPrim => q.type === 'point').map((q) => px(q.p));
  const dots: Box[] = pointPx.map(([x, y]) => ({ minX: x - 5, maxX: x + 5, minY: y - 5, maxY: y + 5 }));
  const axes = drawing.prims
    .filter((q): q is LinePrim => q.type === 'line' && q.role === 'axis' && !q.hidden)
    .map((q) => [px(q.a), px(q.b)] as const);
  const placed: Box[] = [];
  const out: { l: LabelPrim; at: Pt2 }[] = [];
  // Point and vector labels first: they carry the figure's meaning.
  for (const l of labels) {
    if (l.style !== 'point' && l.style !== 'vector') continue;
    const at = px(l.p);
    const [ox, oy] = l.offsetPx;
    const candidates: LabelPrim[] =
      l.style === 'point'
        ? l.custom
          ? [l]
          : [l, { ...l, offsetPx: [-oy, ox] }, { ...l, offsetPx: [oy, -ox] }, { ...l, offsetPx: [-ox, -oy] }]
        : [l];
    const own = dots.filter((d) => Math.abs((d.minX + d.maxX) / 2 - at[0]) < 1 && Math.abs((d.minY + d.maxY) / 2 - at[1]) < 1);
    const others = dots.filter((d) => !own.includes(d));
    const conflicts = (b: Box) =>
      placed.filter((q) => boxesOverlap(q, b)).length +
      others.filter((q) => boxesOverlap(q, b)).length +
      axes.filter(([a, c]) => segmentHitsBox(a, c, b)).length;
    let best = candidates[0];
    let bestCount = Infinity;
    for (const c of candidates) {
      const n = conflicts(labelBox(measure, c, at, fs));
      if (n < bestCount) {
        best = c;
        bestCount = n;
      }
      if (n === 0) break;
    }
    placed.push(labelBox(measure, best, at, fs));
    out.push({ l: best, at });
  }
  const blockers = [...placed, ...dots].map((b) => growBox(b, TICK_CLEARANCE_PX));
  // One outline per solid (its edges), so the gap between two solids or loose points keeps its ticks.
  const solidPts = new Map<string, Pt2[]>();
  for (const q of drawing.prims) {
    if (q.type !== 'line' || q.role !== 'edge' || !q.objectId) continue;
    const list = solidPts.get(q.objectId) ?? [];
    list.push(px(q.a), px(q.b));
    solidPts.set(q.objectId, list);
  }
  const hulls = [...solidPts.values()].map(convexHull).filter((h) => h.length >= 3);
  for (const l of labels) {
    if (l.style === 'point' || l.style === 'vector') continue;
    const at = px(l.p);
    if (l.style === 'tick' || l.style === 'origin') {
      const box = labelBox(measure, l, at, fs);
      if (blockers.some((q) => boxesOverlap(q, box))) continue;
      const c: Pt2 = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
      if (l.style === 'tick' && hulls.some((h) => insideHull(h, c))) continue;
    }
    out.push({ l, at });
  }
  return out;
}

function paintLabel(p: Painter, l: LabelPrim, at: Pt2, fs: number): void {
  const lay = layoutLabel((s, f) => p.measure(s, f), l, at, fs);
  const color = l.selected ? SELECT_COLOR : l.color;
  p.text(l.text, lay.left, lay.y, labelFont(l.style, fs), color, true);

  if (l.style === 'vector') {
    // Arrow above the vector name, as written in textbooks.
    const y = lay.y - labelFont('vector', fs).size * 0.62;
    const x0 = lay.left + 1;
    const x1 = lay.left + lay.mainWidth + 1;
    p.line([x0, y], [x1 - 2, y], { color, width: 1.4 * fs, dash: [], alpha: 1 });
    p.polygon(
      [
        [x1 + 1, y],
        [x1 - 5 * fs, y - 3 * fs],
        [x1 - 5 * fs, y + 3 * fs],
      ],
      color,
      1,
    );
  }
  if (l.sub) p.text(l.sub, lay.left + lay.mainWidth + 2 * fs, lay.y + 1, subFont(fs), l.color, true);
}

export interface PxBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Pixel extent of everything `paintDrawing` would paint (geometry + labels + arrowheads), for cropping exports. */
export function paintedBounds(measure: Painter['measure'], drawing: Drawing, t: PxTransform, style: RenderStyle): PxBox {
  const box: PxBox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = (x: number, y: number, pad = 0) => {
    box.minX = Math.min(box.minX, x - pad);
    box.maxX = Math.max(box.maxX, x + pad);
    box.minY = Math.min(box.minY, y - pad);
    box.maxY = Math.max(box.maxY, y + pad);
  };
  const k = style.lineScale;
  for (const pr of drawing.prims) {
    switch (pr.type) {
      case 'line': {
        if (pr.hidden && !style.showHiddenLines && pr.role !== 'guide') break;
        const [a, b] = [toPx(t, pr.a), toPx(t, pr.b)];
        add(a[0], a[1], 2 * k);
        add(b[0], b[1], 2 * k);
        break;
      }
      case 'polygon':
        pr.pts.forEach((q) => add(...toPx(t, q)));
        pr.more?.forEach((ring) => ring.forEach((q) => add(...toPx(t, q))));
        break;
      case 'arrow':
        add(...toPx(t, pr.tip), 6 * k);
        break;
      case 'tick':
        add(...toPx(t, pr.p), 5 * k);
        break;
      case 'point':
        add(...toPx(t, pr.p), 6 * k);
        break;
      case 'label': {
        const lay = layoutLabel(measure, pr, toPx(t, pr.p), style.fontScale);
        add(lay.left - 2, lay.y - lay.height / 2 - (pr.style === 'vector' ? 6 : 0));
        add(lay.left + lay.totalWidth + 2, lay.y + lay.height / 2);
        break;
      }
    }
  }
  if (!Number.isFinite(box.minX)) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  return box;
}

/** Where each point label ended up on screen (after layout), so the viewport can pick one up and drag it. */
export function pointLabelBoxes(
  measure: Painter['measure'],
  drawing: Drawing,
  px: (q: Pt2) => Pt2,
  fs: number,
): { objectId: string; box: PxBox; offsetPx: Pt2 }[] {
  const out: { objectId: string; box: PxBox; offsetPx: Pt2 }[] = [];
  for (const { l, at } of placeLabels(measure, drawing, px, fs)) {
    if (l.style !== 'point' || !l.objectId) continue;
    out.push({ objectId: l.objectId, box: labelBox(measure, l, at, fs), offsetPx: l.offsetPx });
  }
  return out;
}
