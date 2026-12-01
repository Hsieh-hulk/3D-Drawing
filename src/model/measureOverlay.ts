import { lineGeo, planeGeo, vectorGeo, type Measurable } from './measure';
import { coordsValue, findPoint, segmentEndpoints, vectorEndpoints, type Scene } from './scene';
import type { Vec3 } from './types';
import { add, cross, dot, length, scale, sub } from './vec3';

/**
 * Geometry drawn on the figure for a measurement: the perpendicular and its foot for a distance, an arc for
 * an angle, an arrow for a plane's normal. Plain 3D data; the viewport projects and paints it.
 */
export type Overlay =
  | { kind: 'segment'; a: Vec3; b: Vec3; arrow?: boolean }
  | { kind: 'polyline'; pts: Vec3[] }
  | { kind: 'point'; p: Vec3 };

const EPS = 1e-9;
const unit = (v: Vec3): Vec3 => scale(v, 1 / length(v));

/** Arc between unit directions u and v around `c`, radius r (empty when parallel). */
function arc(c: Vec3, u: Vec3, v: Vec3, r: number): Overlay[] {
  const cosT = Math.max(-1, Math.min(1, dot(u, v)));
  const theta = Math.acos(cosT);
  const sinT = Math.sin(theta);
  if (sinT < 1e-6) return [];
  const pts: Vec3[] = [];
  const N = 20;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const d = add(scale(u, Math.sin((1 - t) * theta) / sinT), scale(v, Math.sin(t * theta) / sinT));
    pts.push(add(c, scale(d, r)));
  }
  return [{ kind: 'polyline', pts }];
}

/** Small square marking a right angle at `c` between unit directions u and v. */
function rightMark(c: Vec3, u: Vec3, v: Vec3, r: number): Overlay {
  const a = add(c, scale(u, r));
  const b = add(a, scale(v, r));
  return { kind: 'polyline', pts: [a, b, add(c, scale(v, r))] };
}

const radiusFor = (...lens: number[]) => 0.35 * Math.max(Math.min(...lens, 3), 0.3);

function footOnLine(p: Vec3, lp: Vec3, u: Vec3): Vec3 {
  const t = dot(sub(p, lp), u) / dot(u, u);
  return add(lp, scale(u, t));
}

function footOnPlane(p: Vec3, n: Vec3, d: number): Vec3 {
  return sub(p, scale(n, (dot(n, p) - d) / dot(n, n)));
}

/** A direction as `{ origin, u }`: vector start or segment start, with the direction in drawing units. */
function directional(scene: Scene, o: Measurable): { at: Vec3; u: Vec3 } | null {
  if (o.kind === 'vector') {
    const e = vectorEndpoints(scene, o);
    const g = vectorGeo(scene, o);
    return e && g.ok ? { at: e.start, u: g.value.u } : null;
  }
  if (o.kind === 'segment') {
    const g = lineGeo(scene, o);
    return g.ok ? { at: g.value.p, u: g.value.u } : null;
  }
  return null;
}

/** What to draw for one object on its own: a plane's normal arrow. */
export function overlayOwn(scene: Scene, o: Measurable): Overlay[] {
  if (o.kind !== 'plane') return [];
  const g = planeGeo(scene, o);
  if (!g.ok) return [];
  const { n, base } = g.value;
  const len = 1.5;
  return [{ kind: 'segment', a: base, b: add(base, scale(unit(n), len)), arrow: true }, { kind: 'point', p: base }];
}

/** What to draw for a pair of objects (same pairing rules as `measurePair`). */
export function overlayPair(scene: Scene, a: Measurable, b: Measurable): Overlay[] {
  if (a.kind === 'plane' && b.kind === 'point') return overlayPair(scene, b, a);

  if (a.kind === 'point') {
    const p = coordsValue(a.coords);
    if (b.kind === 'point') return [{ kind: 'segment', a: p, b: coordsValue(b.coords) }];
    if (b.kind === 'segment') {
      const g = lineGeo(scene, b);
      if (!g.ok) return [];
      const f = footOnLine(p, g.value.p, g.value.u);
      const out: Overlay[] = [{ kind: 'segment', a: p, b: f }, { kind: 'point', p: f }];
      const off = sub(p, f);
      if (length(off) > EPS * Math.max(1, length(p))) out.push(rightMark(f, unit(off), unit(g.value.u), radiusFor(length(off))));
      return out;
    }
    if (b.kind === 'plane') {
      const g = planeGeo(scene, b);
      if (!g.ok) return [];
      const f = footOnPlane(p, g.value.n, g.value.d);
      return [{ kind: 'segment', a: p, b: f }, { kind: 'point', p: f }];
    }
  }

  const da = directional(scene, a);
  const db = directional(scene, b);
  if (da && db) {
    const ua = unit(da.u);
    const ub = unit(db.u);
    const r = radiusFor(length(da.u), length(db.u));
    // The second direction is drawn from the same vertex so the angle between them is visible.
    return [{ kind: 'segment', a: da.at, b: add(da.at, db.u) }, ...arc(da.at, ua, ub, r)];
  }

  if (da && b.kind === 'plane') {
    const g = planeGeo(scene, b);
    if (!g.ok) return [];
    const n = g.value.n;
    const nu = dot(da.u, n);
    if (Math.abs(nu) <= EPS * length(da.u) * length(n)) return [];
    // Where the line meets the plane, and the angle between the line and its shadow on the plane.
    const t = (g.value.d - dot(n, da.at)) / nu;
    const x = add(da.at, scale(da.u, t));
    const nh = unit(n);
    const shadow = sub(da.u, scale(nh, dot(da.u, nh)));
    const out: Overlay[] = [{ kind: 'point', p: x }];
    if (length(shadow) > EPS) {
      out.push({ kind: 'segment', a: x, b: add(x, shadow) }, ...arc(x, unit(da.u), unit(shadow), radiusFor(length(da.u))));
    }
    return out;
  }

  if (a.kind === 'plane' && b.kind === 'plane') {
    const ga = planeGeo(scene, a);
    const gb = planeGeo(scene, b);
    if (!ga.ok || !gb.ok) return [];
    if (length(cross(ga.value.n, gb.value.n)) <= EPS) return [];
    const base = ga.value.base;
    return [
      { kind: 'segment', a: base, b: add(base, scale(unit(ga.value.n), 1.5)), arrow: true },
      { kind: 'segment', a: base, b: add(base, scale(unit(gb.value.n), 1.5)), arrow: true },
      ...arc(base, unit(ga.value.n), unit(gb.value.n), 0.5),
    ];
  }
  return [];
}

/** Marks a picked object in the figure: a ring on a point, its outline for a segment, vector or plane. */
export function overlayHighlight(scene: Scene, o: Measurable): Overlay[] {
  if (o.kind === 'point') return [{ kind: 'point', p: coordsValue(o.coords) }];
  if (o.kind === 'segment') {
    const e = segmentEndpoints(scene, o);
    return e ? [{ kind: 'polyline', pts: [e.start, e.end] }] : [];
  }
  if (o.kind === 'vector') {
    const e = vectorEndpoints(scene, o);
    return e ? [{ kind: 'polyline', pts: [e.start, e.end] }] : [];
  }
  const pts = o.pointIds.map((id) => findPoint(scene, id));
  if (pts.some((p) => !p)) return [];
  const ring = pts.map((p) => coordsValue(p!.coords));
  return [{ kind: 'polyline', pts: [...ring, ring[0]] }];
}
