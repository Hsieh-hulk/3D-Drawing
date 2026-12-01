import { describe, expect, it } from 'vitest';
import { fitPlan, NO_INSETS } from '../src/render3d/fit';

const box = { minX: -1, maxX: 1, minY: -1, maxY: 1 };

describe('fitPlan', () => {
  it('without insets centres the box and fits the smaller dimension', () => {
    const r = fitPlan(box, 800, 600, NO_INSETS);
    expect(r.offsetPx).toEqual([0, 0]);
    expect(r.scaleNeeded).toBeCloseTo(600 / 2.4);
  });

  it('shrinks the zoom and moves the centre away from the floating bars', () => {
    const r = fitPlan(box, 800, 600, { top: 60, right: 0, bottom: 100, left: 0 });
    expect(r.scaleNeeded).toBeCloseTo(440 / 2.4);
    expect(r.offsetPx).toEqual([0, -20]); // free area sits 20px above the screen centre
  });

  it('never divides by a zero-size free area', () => {
    const r = fitPlan(box, 100, 100, { top: 80, right: 0, bottom: 80, left: 0 });
    expect(Number.isFinite(r.scaleNeeded)).toBe(true);
  });

  it('keeps room for point labels, but never more than 22% of the screen per side', () => {
    const plain = fitPlan(box, 800, 600, NO_INSETS);
    const padded = fitPlan(box, 800, 600, NO_INSETS, { x: 80, y: 30 });
    expect(padded.scaleNeeded).toBeCloseTo(540 / 2.4); // height 600 - 2*30
    expect(padded.scaleNeeded).toBeLessThan(plain.scaleNeeded);
    const huge = fitPlan(box, 400, 300, NO_INSETS, { x: 500, y: 500 });
    expect(huge.scaleNeeded).toBeCloseTo((300 * 0.56) / 2.4);
  });
});
