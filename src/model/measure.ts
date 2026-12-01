import { formatDecimal, formatDegrees, formatExact, formatVec, specialAngleFromCos, toFraction } from './exactForm';
import {
  findPoint,
  segmentEndpoints,
  segmentLabel,
  vectorComponents,
  vectorLabel,
  type PlaneObj,
  type PointObj,
  type Scene,
  type SceneObject,
  type SegmentObj,
  type VectorObj,
  coordsValue,
  objectName,
} from './scene';
import type { Vec3 } from './types';
import { cross, dot, length, sub } from './vec3';

/**
 * Measurements shown in the object list's info card. Everything is computed here as plain strings (result
 * plus textbook-style working), so the UI only lays them out and the maths is unit-tested.
 */

export interface MeasureLine {
  label: string;
  result: string;
  steps: string[];
}

export interface MeasureResult {
  lines: MeasureLine[];
  notice?: string;
}

export type Measurable = PointObj | VectorObj | SegmentObj | PlaneObj;

export const NOTICE = {
  zeroVector: '零向量，沒有方向，無法計算夾角',
  collinear: '這些點共線，無法決定平面',
  missing: '缺少端點，無法計算',
  zeroSegment: '長度為 0 的線段，沒有方向',
  notCoplanar: (triple: string) => `這些點不在同一平面上，以 ${triple} 計算`,
} as const;

export function isMeasurable(o: SceneObject): o is Measurable {
  return o.kind === 'point' || o.kind === 'vector' || o.kind === 'segment' || o.kind === 'plane';
}

/** Tolerance scaled to the coordinates involved: 1e-9 × max(1, largest |coordinate|). */
export function epsFor(...vs: Vec3[]): number {
  let m = 1;
  for (const v of vs) for (const c of v) m = Math.max(m, Math.abs(c));
  return 1e-9 * m;
}

/** "(-1)²" for negatives so the working reads correctly. */
export const sq = (x: number) => (x < 0 ? `(${formatExact(x)})²` : `${formatExact(x)}²`);

/** Length line with working: |u| = √(1² + 2² + 2²) = √9 = 3. */
export function lengthLine(name: string, v: Vec3): MeasureLine {
  const sum = dot(v, v);
  const result = formatExact(Math.sqrt(sum));
  const steps = [`${name} = √(${v.map(sq).join(' + ')})`];
  const mid = `= √${formatExact(sum)}`;
  if (mid !== `= ${result}`) steps.push(mid);
  steps.push(`= ${result}`);
  return { label: '長度', result, steps };
}

// ---------- planes ----------

export interface PlaneInfo {
  /** Normal in display form (integer coefficients when possible): n · x = d. */
  n: Vec3;
  d: number;
  /** A point on the plane. */
  base: Vec3;
  /** Names of the three points the plane was computed from, e.g. "ABC". */
  triple: string;
  /** The same three names one by one (names like A' or A1 are more than one character). */
  names: [string, string, string];
  coplanar: boolean;
}

/** a, b, c, d scaled to coprime integers (first non-zero positive), or to a unit normal when not rational. */
function planeCoefficients(n: Vec3, d: number): [Vec3, number] {
  const all = [...n, d];
  const fr = all.map(toFraction);
  let out: number[];
  if (fr.every((f) => f !== null)) {
    const fs = fr as [number, number][];
    const g = (a: number, b: number): number => (b ? g(b, a % b) : Math.abs(a));
    const lcm = fs.reduce((acc, [, q]) => (acc * q) / g(acc, q), 1);
    const ints = fs.map(([p, q]) => (p * lcm) / q);
    const div = ints.reduce((acc, x) => g(acc, x), 0) || 1;
    out = ints.map((x) => x / div);
  } else {
    const len = length(n);
    out = all.map((x) => x / len);
  }
  const first = out.slice(0, 3).find((x) => Math.abs(x) > 1e-12) ?? 1;
  if (first < 0) out = out.map((x) => -x);
  out = out.map((x) => (Math.abs(x) < 1e-12 ? 0 : x));
  return [[out[0], out[1], out[2]], out[3]];
}

export function planeInfo(scene: Scene, pl: PlaneObj): PlaneInfo | null {
  const pts = pl.pointIds.map((id) => findPoint(scene, id));
  if (pts.some((p) => !p)) return null;
  const ps = pts as PointObj[];
  const pos = ps.map((p) => coordsValue(p.coords));
  const eps = epsFor(...pos);
  const p0 = pos[0];
  const j = pos.findIndex((p) => length(sub(p, p0)) > eps);
  if (j < 0) return null;
  let k = -1;
  let raw: Vec3 = [0, 0, 0];
  for (let i = j + 1; i < pos.length; i++) {
    const c = cross(sub(pos[j], p0), sub(pos[i], p0));
    if (length(c) > eps * Math.max(1, length(sub(pos[j], p0)))) {
      k = i;
      raw = c;
      break;
    }
  }
  if (k < 0) return null;
  const unit: Vec3 = [raw[0] / length(raw), raw[1] / length(raw), raw[2] / length(raw)];
  const coplanar = pos.every((p) => Math.abs(dot(unit, sub(p, p0))) <= eps * 10);
  const [n, d] = planeCoefficients(raw, dot(raw, p0));
  const names: [string, string, string] = [ps[0].name, ps[j].name, ps[k].name];
  return { n, d, base: p0, triple: names.join(''), names, coplanar };
}

const fmtCoef = (x: number) => (Number.isInteger(x) ? String(x) : formatDecimal(x));

/** n · x = d as text: "x + y + z = 1", "6x + 3y + 2z = 6", "z = 0". */
export function planeEquation(n: Vec3, d: number): string {
  const fmt = fmtCoef;
  let s = '';
  (['x', 'y', 'z'] as const).forEach((v, i) => {
    const c = n[i];
    if (c === 0) return;
    const mag = Math.abs(c);
    const coef = mag === 1 ? '' : fmt(mag);
    if (!s) s = `${c < 0 ? '-' : ''}${coef}${v}`;
    else s += ` ${c < 0 ? '-' : '+'} ${coef}${v}`;
  });
  return `${s} = ${fmt(d)}`;
}

// ---------- own measurements ----------

export function measureOwn(scene: Scene, o: Measurable): MeasureResult {
  switch (o.kind) {
    case 'point':
      return { lines: [{ label: '座標', result: formatVec(coordsValue(o.coords)), steps: [] }] };
    case 'vector': {
      const v = vectorComponents(scene, o);
      if (!v) return { lines: [], notice: NOTICE.missing };
      const name = vectorLabel(scene, o);
      return {
        lines: [{ label: '分量', result: formatVec(v), steps: [] }, lengthLine(`|${name}→|`, v)],
      };
    }
    case 'segment': {
      const e = segmentEndpoints(scene, o);
      if (!e) return { lines: [], notice: NOTICE.missing };
      const name = segmentLabel(scene, o);
      const d = sub(e.end, e.start);
      if (length(d) <= epsFor(e.start, e.end)) return { lines: [], notice: NOTICE.zeroSegment };
      const a = findPoint(scene, o.a)?.name ?? '?';
      const b = findPoint(scene, o.b)?.name ?? '?';
      const dir: MeasureLine = {
        label: '方向向量',
        result: formatVec(d),
        steps: [`${name}→ = ${b} − ${a} = ${formatVec(e.end)} − ${formatVec(e.start)}`, `= ${formatVec(d)}`],
      };
      return { lines: o.infinite ? [dir] : [lengthLine(`|${name}|`, d), dir] };
    }
    case 'plane': {
      const info = planeInfo(scene, o);
      if (!info) {
        const missing = o.pointIds.some((id) => !findPoint(scene, id));
        return { lines: [], notice: missing ? NOTICE.missing : NOTICE.collinear };
      }
      const t = info.names;
      const lines: MeasureLine[] = [
        {
          label: '法向量',
          result: `(${info.n.map(fmtCoef).join(', ')})`,
          steps: [`n→ = ${t[0]}${t[1]}→ × ${t[0]}${t[2]}→，化簡為 (${info.n.map(fmtCoef).join(', ')})`],
        },
        {
          label: '方程式',
          result: planeEquation(info.n, info.d),
          steps: [`代入 ${t[0]} ${formatVec(info.base)}：d = n · ${t[0]} = ${fmtCoef(info.d)}`],
        },
      ];
      return info.coplanar ? { lines: [lines[1], lines[0]] } : { lines: [lines[1], lines[0]], notice: NOTICE.notCoplanar(info.triple) };
    }
  }
}

// ---------- comparisons ----------

export interface MeasureTarget {
  id: string;
  label: string;
}

const PARTNERS: Record<Measurable['kind'], Measurable['kind'][]> = {
  point: ['point', 'segment', 'plane'],
  vector: ['vector', 'segment', 'plane'],
  segment: ['segment', 'plane'],
  plane: ['plane', 'point'],
};

/** True when `measurePair` has something to say about these two kinds of object. */
export const canMeasurePair = (a: Measurable, b: Measurable): boolean => PARTNERS[a.kind].includes(b.kind);

/** Objects `o` can be compared with, in list order, without `o` itself. */
export function compareTargets(scene: Scene, o: Measurable): MeasureTarget[] {
  const kinds = PARTNERS[o.kind];
  return scene.objects
    .filter((x): x is Measurable => x.id !== o.id && isMeasurable(x) && kinds.includes(x.kind))
    .map((x) => ({ id: x.id, label: objectName(scene, x) }));
}

export interface LineGeo {
  p: Vec3;
  u: Vec3;
  /** First endpoint's name, e.g. "A". */
  a: string;
  /** Direction name for working, e.g. "AB→". */
  dir: string;
  /** Set for a finite segment: distances are measured to the line through it. */
  note?: string;
}

export type Geo<T> = { ok: true; value: T } | { ok: false; notice: string };

export function lineGeo(scene: Scene, sg: SegmentObj): Geo<LineGeo> {
  const e = segmentEndpoints(scene, sg);
  if (!e) return { ok: false, notice: NOTICE.missing };
  const u = sub(e.end, e.start);
  if (length(u) <= epsFor(e.start, e.end)) return { ok: false, notice: NOTICE.zeroSegment };
  const label = segmentLabel(scene, sg);
  const note = sg.infinite ? undefined : `以線段 ${label} 所在直線計算`;
  return { ok: true, value: { p: e.start, u, a: findPoint(scene, sg.a)?.name ?? '?', dir: `${label}→`, note } };
}

export function planeGeo(scene: Scene, pl: PlaneObj): Geo<PlaneInfo> {
  const info = planeInfo(scene, pl);
  if (!info) return { ok: false, notice: pl.pointIds.some((id) => !findPoint(scene, id)) ? NOTICE.missing : NOTICE.collinear };
  return { ok: true, value: info };
}

export function vectorGeo(scene: Scene, v: VectorObj): Geo<{ u: Vec3; name: string }> {
  const u = vectorComponents(scene, v);
  if (!u) return { ok: false, notice: NOTICE.missing };
  if (length(u) <= epsFor(u)) return { ok: false, notice: NOTICE.zeroVector };
  return { ok: true, value: { u, name: `${vectorLabel(scene, v)}→` } };
}

/** A tiny result (rounding noise) reads as 0, never "-0" or 1e-17. */
const clean = (x: number, eps = 1e-12) => (Math.abs(x) <= eps ? 0 : x);
const cleanVec = (v: Vec3): Vec3 => [clean(v[0]), clean(v[1]), clean(v[2])];

/**
 * Angle between directions a and b.
 * - 'vector': cos θ = a·b / (|a||b|), 0°–180°
 * - 'line':   cos θ = |a·b| / (|a||b|), 0°–90°
 * - 'sin':    sin θ = |a·n| / (|a||n|), a line (or vector) against a plane with normal n
 */
function angleLine(a: Vec3, b: Vec3, mode: 'vector' | 'line' | 'sin', names: [string, string]): MeasureLine {
  const la = length(a);
  const lb = length(b);
  const raw = dot(a, b);
  const num = mode === 'vector' ? raw : Math.abs(raw);
  const c = Math.max(-1, Math.min(1, num / (la * lb)));
  const fn = mode === 'sin' ? 'sin' : 'cos';
  const top = mode === 'vector' ? `${names[0]}·${names[1]}` : `|${names[0]}·${names[1]}|`;
  const steps = [`${fn} θ = ${top} / (|${names[0]}||${names[1]}|)`, `= ${formatExact(clean(num))} / (${formatExact(la)} · ${formatExact(lb)})`];
  // sin θ = c is looked up as cos(90° − θ) = c.
  const viaCos = specialAngleFromCos(c);
  const special = viaCos === null ? null : mode === 'sin' ? 90 - viaCos : viaCos;
  let result: string;
  if (special !== null) {
    result = `${special}°`;
    steps.push(`${fn} θ = ${formatExact(c)}，θ = ${result}`);
  } else {
    const deg = ((mode === 'sin' ? Math.asin(c) : Math.acos(c)) * 180) / Math.PI;
    result = formatDegrees(deg);
    steps.push(`θ = arc${fn}(${formatDecimal(c)}) ≈ ${result}`);
  }
  return { label: '夾角', result, steps };
}

/** A factor in a product: negatives in brackets, so working never reads "+ -1·1" or "3·-1". */
const factor = (x: number) => (x < 0 ? `(${formatExact(x)})` : formatExact(x));

function dotLine(a: Vec3, b: Vec3, names: [string, string]): MeasureLine {
  const terms = a.map((x, i) => `${factor(x)}·${factor(b[i])}`);
  const result = formatExact(clean(dot(a, b)));
  return { label: '內積', result, steps: [`${names[0]}·${names[1]} = ${terms.join(' + ')}`, `= ${result}`] };
}

function crossLine(a: Vec3, b: Vec3, names: [string, string]): MeasureLine {
  const c = cleanVec(cross(a, b));
  const det = (i: number, j: number) => `${factor(a[i])}·${factor(b[j])} − ${factor(a[j])}·${factor(b[i])}`;
  return {
    label: '外積',
    result: formatVec(c),
    steps: [`${names[0]} × ${names[1]} = (${det(1, 2)}, ${det(2, 0)}, ${det(0, 1)})`, `= ${formatVec(c)}`],
  };
}

function distanceLine(steps: string[], value: number): MeasureLine {
  const result = formatExact(value);
  return { label: '距離', result, steps: [...steps, `= ${result}`] };
}

function pointPlaneDistance(p: Vec3, pl: PlaneInfo): MeasureLine {
  const terms: string[] = [];
  pl.n.forEach((k, i) => {
    if (k === 0) return;
    const t = k * p[i];
    terms.push(terms.length === 0 ? formatExact(t) : `${t < 0 ? '-' : '+'} ${formatExact(Math.abs(t))}`);
  });
  if (pl.d !== 0) terms.push(`${pl.d > 0 ? '-' : '+'} ${formatExact(Math.abs(pl.d))}`);
  const den = length(pl.n);
  const num = clean(Math.abs(dot(pl.n, p) - pl.d), epsFor(p, pl.base) * den);
  return distanceLine(
    [
      `平面 ax + by + cz = k，d = |ax₀ + by₀ + cz₀ − k| / √(a² + b² + c²)`,
      `= |${terms.join(' ') || '0'}| / √(${pl.n.map(sq).join(' + ')})`,
      `= ${formatExact(num)} / ${formatExact(den)}`,
    ],
    num / den,
  );
}

function pointLineDistance(p: Vec3, pName: string, l: LineGeo): MeasureLine {
  const ap = sub(p, l.p);
  const c = cleanVec(cross(ap, l.u));
  const v = `${l.a}${pName}→`;
  const value = clean(length(c) / length(l.u), epsFor(p, l.p));
  return distanceLine(
    [`d = |${v} × ${l.dir}| / |${l.dir}|${l.note ? `（${l.note}）` : ''}`, `${v} = ${formatVec(ap)}，${v} × ${l.dir} = ${formatVec(c)}`, `= ${formatExact(length(c))} / ${formatExact(length(l.u))}`],
    value,
  );
}

export function measurePair(scene: Scene, a: Measurable, b: Measurable): MeasureResult {
  const fail = (g: { ok: false; notice: string }): MeasureResult => ({ lines: [], notice: g.notice });

  if (a.kind === 'plane' && b.kind === 'point') return measurePair(scene, b, a);

  if (a.kind === 'point') {
    const p = coordsValue(a.coords);
    if (b.kind === 'point') return { lines: [{ ...lengthLine(`|${a.name}${b.name}|`, sub(coordsValue(b.coords), p)), label: '距離' }] };
    if (b.kind === 'segment') {
      const g = lineGeo(scene, b);
      return g.ok ? { lines: [pointLineDistance(p, a.name, g.value)] } : fail(g);
    }
    if (b.kind === 'plane') {
      const g = planeGeo(scene, b);
      return g.ok ? { lines: [pointPlaneDistance(p, g.value)] } : fail(g);
    }
  }

  if (a.kind === 'vector') {
    const ga = vectorGeo(scene, a);
    if (!ga.ok) return fail(ga);
    const { u, name } = ga.value;
    if (b.kind === 'vector') {
      const gb = vectorGeo(scene, b);
      if (!gb.ok) return fail(gb);
      const names: [string, string] = [name, gb.value.name];
      return { lines: [dotLine(u, gb.value.u, names), angleLine(u, gb.value.u, 'vector', names), crossLine(u, gb.value.u, names)] };
    }
    if (b.kind === 'segment') {
      const gb = lineGeo(scene, b);
      if (!gb.ok) return fail(gb);
      const names: [string, string] = [name, gb.value.dir];
      return { lines: [dotLine(u, gb.value.u, names), angleLine(u, gb.value.u, 'vector', names), crossLine(u, gb.value.u, names)] };
    }
    if (b.kind === 'plane') {
      const gb = planeGeo(scene, b);
      return gb.ok ? { lines: [angleLine(u, gb.value.n, 'sin', [name, 'n→'])] } : fail(gb);
    }
  }

  if (a.kind === 'segment') {
    const ga = lineGeo(scene, a);
    if (!ga.ok) return fail(ga);
    if (b.kind === 'segment') {
      const gb = lineGeo(scene, b);
      return gb.ok ? lineLine(ga.value, gb.value) : fail(gb);
    }
    if (b.kind === 'plane') {
      const gb = planeGeo(scene, b);
      return gb.ok ? linePlane(ga.value, gb.value) : fail(gb);
    }
  }

  if (a.kind === 'plane' && b.kind === 'plane') {
    const ga = planeGeo(scene, a);
    if (!ga.ok) return fail(ga);
    const gb = planeGeo(scene, b);
    return gb.ok ? planePlane(ga.value, gb.value) : fail(gb);
  }

  return { lines: [] };
}

const relation = (result: string, steps: string[] = []): MeasureLine => ({ label: '位置關係', result, steps });
const parallelTol = (a: Vec3, b: Vec3) => 1e-9 * length(a) * length(b);

function lineLine(l1: LineGeo, l2: LineGeo): MeasureResult {
  const c = cross(l1.u, l2.u);
  const w = sub(l2.p, l1.p);
  const eps = epsFor(l1.p, l2.p, l1.u, l2.u);
  if (length(c) <= parallelTol(l1.u, l2.u)) {
    const zero: MeasureLine = { label: '夾角', result: '0°', steps: [`${l1.dir} × ${l2.dir} = 0，方向平行`] };
    if (length(cross(w, l1.u)) <= eps * length(l1.u)) return { lines: [relation('重合', ['方向平行，且有共同點']), zero] };
    const d = pointLineDistance(l2.p, l2.a, l1);
    return { lines: [relation('平行', ['方向平行，沒有共同點']), zero, d] };
  }
  const mixed = dot(w, c);
  const angle = angleLine(l1.u, l2.u, 'line', [l1.dir, l2.dir]);
  if (Math.abs(mixed) <= eps * length(c)) {
    return { lines: [relation('相交', ['不平行且共平面（混合積為 0）']), angle, { label: '距離', result: '0', steps: ['兩直線相交，距離為 0'] }] };
  }
  const w12 = `${l1.a}${l2.a}→`;
  return {
    lines: [
      relation('歪斜', ['不平行也不相交（混合積不為 0）']),
      angle,
      distanceLine([`d = |${w12} · (${l1.dir} × ${l2.dir})| / |${l1.dir} × ${l2.dir}|`, `= ${formatExact(Math.abs(mixed))} / ${formatExact(length(c))}`], Math.abs(mixed) / length(c)),
    ],
  };
}

function linePlane(l: LineGeo, pl: PlaneInfo): MeasureResult {
  if (Math.abs(dot(l.u, pl.n)) <= parallelTol(l.u, pl.n)) {
    const d = pointPlaneDistance(l.p, pl);
    const inPlane = d.result === '0';
    return { lines: [relation(inPlane ? '在平面上' : '平行', [`${l.dir} · n = 0，直線與平面平行`]), d] };
  }
  return { lines: [angleLine(l.u, pl.n, 'sin', [l.dir, 'n→'])] };
}

function planePlane(p1: PlaneInfo, p2: PlaneInfo): MeasureResult {
  if (length(cross(p1.n, p2.n)) <= parallelTol(p1.n, p2.n)) {
    const d = pointPlaneDistance(p2.base, p1);
    return { lines: [relation(d.result === '0' ? '重合' : '平行', ['n₁ × n₂ = 0，法向量平行']), d] };
  }
  return { lines: [angleLine(p1.n, p2.n, 'line', ['n₁→', 'n₂→'])] };
}
