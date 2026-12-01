import { describe, expect, it } from 'vitest';
import { runCommand } from '../src/model/commands';
import type { Measurable } from '../src/model/measure';
import { overlayOwn, overlayPair } from '../src/model/measureOverlay';
import { EMPTY_SCENE, planes, pointByName, segments, vectorByName, type Scene } from '../src/model/scene';
import type { Vec3 } from '../src/model/types';

function build(...inputs: string[]): Scene {
  let s = EMPTY_SCENE;
  for (const input of inputs) {
    const r = runCommand(input, s);
    if (!r.ok) throw new Error(`${input}: ${r.error}`);
    s = r.scene;
  }
  return s;
}
const P = (s: Scene, n: string) => pointByName(s, n)! as Measurable;
const near = (a: Vec3, b: Vec3) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

describe('overlayPair', () => {
  it('point to line: perpendicular segment ends at the foot, with a right-angle mark', () => {
    const s = build('A(0,0,0)', 'B(4,0,0)', '線段 AB', 'P(1,3,0)');
    const o = overlayPair(s, P(s, 'P'), segments(s)[0]);
    const seg = o.find((x) => x.kind === 'segment');
    expect(seg && seg.kind === 'segment' && near(seg.b, [1, 0, 0])).toBe(true);
    expect(o.some((x) => x.kind === 'point')).toBe(true);
    expect(o.some((x) => x.kind === 'polyline')).toBe(true);
  });

  it('point to plane: foot is the orthogonal projection', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC', 'P(2,3,5)');
    const o = overlayPair(s, P(s, 'P'), planes(s)[0]);
    const seg = o.find((x) => x.kind === 'segment');
    expect(seg && seg.kind === 'segment' && near(seg.b, [2, 3, 0])).toBe(true);
  });

  it('point to a point on the line has no right-angle mark', () => {
    const s = build('A(0,0,0)', 'B(4,0,0)', '線段 AB', 'P(2,0,0)');
    const o = overlayPair(s, P(s, 'P'), segments(s)[0]);
    expect(o.some((x) => x.kind === 'polyline')).toBe(false);
  });

  it('vector angle: an arc whose points stay at the same distance from the vertex', () => {
    const s = build('u = (1, 0, 0)', 'v = (0, 2, 0)');
    const o = overlayPair(s, vectorByName(s, 'u')!, vectorByName(s, 'v')!);
    const arc = o.find((x) => x.kind === 'polyline');
    expect(arc && arc.kind === 'polyline').toBe(true);
    if (arc && arc.kind === 'polyline') {
      const r = Math.hypot(...arc.pts[0]);
      for (const p of arc.pts) expect(Math.hypot(...p)).toBeCloseTo(r, 9);
    }
  });

  it('parallel vectors give no arc and never NaN', () => {
    const s = build('u = (1, 0, 0)', 'v = (2, 0, 0)');
    const o = overlayPair(s, vectorByName(s, 'u')!, vectorByName(s, 'v')!);
    expect(o.some((x) => x.kind === 'polyline')).toBe(false);
  });

  it('line meeting a plane: marks the intersection point', () => {
    const s = build('A(0,0,1)', 'B(1,0,2)', '線段 AB', 'C(0,0,0)', 'D(1,0,0)', 'E(0,1,0)', '平面 CDE');
    const o = overlayPair(s, segments(s)[0], planes(s)[0]);
    const pt = o.find((x) => x.kind === 'point');
    expect(pt && pt.kind === 'point' && near(pt.p, [-1, 0, 0])).toBe(true);
  });
});

describe('overlayOwn', () => {
  it('a plane gets a normal arrow', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC');
    const o = overlayOwn(s, planes(s)[0]);
    expect(o.some((x) => x.kind === 'segment' && x.arrow)).toBe(true);
  });
  it('a point has nothing extra', () => {
    const s = build('A(0,0,0)');
    expect(overlayOwn(s, P(s, 'A'))).toEqual([]);
  });
});
