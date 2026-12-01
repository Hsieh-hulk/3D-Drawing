import { describe, expect, it } from 'vitest';
import type { Drawing, LabelPrim, LinePrim, PointPrim, Prim, Pt2 } from '../src/projection/types';
import { placeLabels, type FontSpec } from '../src/render2d/paint';

/** Deterministic stand-in for canvas text measurement (node has no canvas). */
const measure = (s: string, f: FontSpec) => [...s].length * f.size * 0.55;
/** Prims are given directly in px (y down) to keep the geometry readable. */
const px = (q: Pt2): Pt2 => q;

const drawing = (prims: Prim[]): Drawing => ({ prims, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 } });
const point = (x: number, y: number): PointPrim => ({ type: 'point', p: [x, y], color: '#000', hidden: false });
const pointLabel = (text: string, x: number, y: number, offsetPx: Pt2 = [10, 10]): LabelPrim => ({
  type: 'label',
  p: [x, y],
  text,
  style: 'point',
  color: '#000',
  offsetPx,
});
const tick = (text: string, x: number, y: number): LabelPrim => ({ type: 'label', p: [x, y], text, style: 'tick', color: '#777', offsetPx: [0, 0] });
const axis = (a: Pt2, b: Pt2): LinePrim => ({ type: 'line', a, b, hidden: false, color: '#d00', role: 'axis' });
const edge = (objectId: string, a: Pt2, b: Pt2): LinePrim => ({ type: 'line', a, b, hidden: false, color: '#000', role: 'edge', objectId });

describe('placeLabels', () => {
  it('moves a point label off an axis line that runs through its first position', () => {
    // First candidate centre: (110, 90) (offset y is up, px y is down). A vertical axis at x = 110 crosses it.
    const d = drawing([point(100, 100), pointLabel('D', 100, 100), axis([110, 0], [110, 300])]);
    const out = placeLabels(measure, d, px, 1);
    const placed = out.find((o) => o.l.text === 'D')!;
    expect(placed.l.offsetPx).not.toEqual([10, 10]);
    // The chosen candidate's centre is clear of the axis by at least half the label width.
    const cx = placed.at[0] + placed.l.offsetPx[0];
    expect(Math.abs(cx - 110)).toBeGreaterThan(5);
  });

  it('keeps the first position when it is already clear', () => {
    const d = drawing([point(100, 100), pointLabel('A', 100, 100), axis([0, 200], [300, 200])]);
    const placed = placeLabels(measure, d, px, 1).find((o) => o.l.text === 'A')!;
    expect(placed.l.offsetPx).toEqual([10, 10]);
  });

  it('drops a tick number that would sit right next to a point label', () => {
    // Label "H" centred at (110, 90), about 10 px wide; tick "-4.5" just past its right edge, within the 4 px margin.
    const d = drawing([point(100, 100), pointLabel('H', 100, 100), tick('-4.5', 128, 90)]);
    const texts = placeLabels(measure, d, px, 1).map((o) => o.l.text);
    expect(texts).toContain('H');
    expect(texts).not.toContain('-4.5');
  });

  it('drops tick numbers inside a solid and keeps the ones outside it', () => {
    const c: Pt2[] = [
      [100, 100],
      [200, 100],
      [200, 200],
      [100, 200],
    ];
    const edges = c.map((a, i) => edge('cube', a, c[(i + 1) % 4]));
    const d = drawing([...edges, tick('1', 150, 150), tick('5', 400, 150)]);
    const texts = placeLabels(measure, d, px, 1).map((o) => o.l.text);
    expect(texts).not.toContain('1');
    expect(texts).toContain('5');
  });

  it('keeps tick numbers between loose points (only solids count as a figure)', () => {
    const d = drawing([point(100, 100), point(200, 100), point(200, 200), point(100, 200), tick('1', 150, 150)]);
    expect(placeLabels(measure, d, px, 1).map((o) => o.l.text)).toContain('1');
  });

  it('keeps every tick number when there is no figure', () => {
    const d = drawing([tick('1', 50, 50), tick('2', 100, 50), tick('3', 150, 50)]);
    expect(placeLabels(measure, d, px, 1).map((o) => o.l.text)).toEqual(['1', '2', '3']);
  });

  it('merges point labels that land on the same screen position into one "E / A" label', () => {
    // Top view: A–D sit exactly under E–H, so both names would otherwise be drawn on top of each other.
    const d = drawing([point(100, 100), pointLabel('E', 100, 100), point(100, 100), pointLabel('A', 100, 100), point(300, 100), pointLabel('B', 300, 100)]);
    const texts = placeLabels(measure, d, px, 1)
      .filter((o) => o.l.style === 'point')
      .map((o) => o.l.text);
    expect(texts).toEqual(['E / A', 'B']);
  });

  it('does not merge point labels that are merely close', () => {
    const d = drawing([point(100, 100), pointLabel('A', 100, 100), point(110, 100), pointLabel('B', 110, 100)]);
    const texts = placeLabels(measure, d, px, 1).map((o) => o.l.text);
    expect(texts).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('leaves a hand-placed label exactly where it is, even on top of an axis, and never merges it', () => {
    const custom: LabelPrim = { ...pointLabel('A', 100, 100, [10, 10]), custom: true };
    const d = drawing([point(100, 100), custom, point(100, 100), pointLabel('B', 100, 100), axis([110, 0], [110, 300])]);
    const out = placeLabels(measure, d, px, 1).filter((o) => o.l.style === 'point');
    expect(out.map((o) => o.l.text).sort()).toEqual(['A', 'B']);
    expect(out.find((o) => o.l.text === 'A')!.l.offsetPx).toEqual([10, 10]);
  });
});
