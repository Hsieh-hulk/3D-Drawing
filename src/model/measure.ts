import { formatDecimal, formatExact, formatVec, toFraction } from './exactForm';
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
  return { n, d, base: p0, triple: [ps[0], ps[j], ps[k]].map((p) => p.name).join(''), coplanar };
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
        lines: [{ label: '分量', result: formatVec(v), steps: [] }, lengthLine(`|${name}|`, v)],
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
      const t = info.triple;
      const lines: MeasureLine[] = [
        {
          label: '法向量',
          result: `(${info.n.map(fmtCoef).join(', ')})`,
          steps: [`n = ${t[0]}${t[1]}→ × ${t[0]}${t[2]}→，化簡為 (${info.n.map(fmtCoef).join(', ')})`],
        },
        {
          label: '方程式',
          result: planeEquation(info.n, info.d),
          steps: [`代入 ${t[0]} ${formatVec(info.base)}：d = n · ${t[0]} = ${fmtCoef(info.d)}`],
        },
      ];
      return info.coplanar ? { lines: [lines[1], lines[0]] } : { lines: [lines[1], lines[0]], notice: NOTICE.notCoplanar(t) };
    }
  }
}
