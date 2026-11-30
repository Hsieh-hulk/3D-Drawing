import { describe, expect, it } from 'vitest';
import { runCommand } from '../src/model/commands';
import { measureOwn, type MeasureResult } from '../src/model/measure';
import { EMPTY_SCENE, planes, pointByName, segments, vectorByName, type Scene } from '../src/model/scene';

function build(...inputs: string[]): Scene {
  let s = EMPTY_SCENE;
  for (const input of inputs) {
    const r = runCommand(input, s);
    if (!r.ok) throw new Error(`${input}: ${r.error}`);
    s = r.scene;
  }
  return s;
}

const line = (r: MeasureResult, label: string) => {
  const l = r.lines.find((x) => x.label === label);
  if (!l) throw new Error(`no line ${label} in ${JSON.stringify(r)}`);
  return l;
};

describe('measureOwn', () => {
  it('shows a point’s coordinates', () => {
    const s = build('A(1, 2, 3)');
    expect(line(measureOwn(s, pointByName(s, 'A')!), '座標').result).toBe('(1, 2, 3)');
  });

  it('gives a vector’s components and length with steps', () => {
    const s = build('u = (1, 2, 2)');
    const r = measureOwn(s, vectorByName(s, 'u')!);
    expect(line(r, '分量').result).toBe('(1, 2, 2)');
    const len = line(r, '長度');
    expect(len.result).toBe('3');
    expect(len.steps).toContain('|u| = √(1² + 2² + 2²)');
  });

  it('gives a segment’s length as a radical and its direction', () => {
    const s = build('A(0,0,0)', 'G(2,2,2)', '線段 AG');
    const r = measureOwn(s, segments(s)[0]);
    expect(line(r, '長度').result).toBe('2√3');
    expect(line(r, '方向向量').result).toBe('(2, 2, 2)');
  });

  it('gives a line only its direction', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', '直線 AB');
    const r = measureOwn(s, segments(s)[0]);
    expect(r.lines.map((l) => l.label)).toEqual(['方向向量']);
  });

  it('writes plane equations with integer coefficients', () => {
    const s1 = build('A(1,0,0)', 'B(0,1,0)', 'C(0,0,1)', '平面 ABC');
    const r1 = measureOwn(s1, planes(s1)[0]);
    expect(line(r1, '方程式').result).toBe('x + y + z = 1');
    expect(line(r1, '法向量').result).toBe('(1, 1, 1)');

    const s2 = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC');
    expect(line(measureOwn(s2, planes(s2)[0]), '方程式').result).toBe('z = 0');

    const s3 = build('A(0,0,0)', 'B(2,0,0)', 'C(0,4,0)', '平面 ABC');
    expect(line(measureOwn(s3, planes(s3)[0]), '方程式').result).toBe('z = 0');

    const s4 = build('A(1,0,0)', 'B(0,2,0)', 'C(0,0,3)', '平面 ABC');
    expect(line(measureOwn(s4, planes(s4)[0]), '方程式').result).toBe('6x + 3y + 2z = 6');
  });

  it('warns when a plane’s points are no longer coplanar', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', 'D(1,1,0)', '平面 ABCD', 'D(0,0,5)');
    const r = measureOwn(s, planes(s)[0]);
    expect(r.notice).toBe('這些點不在同一平面上，以 ABC 計算');
    expect(line(r, '方程式').result).toBe('z = 0');
  });

  it('refuses a plane whose points became collinear', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC', 'C(2,0,0)');
    const r = measureOwn(s, planes(s)[0]);
    expect(r.notice).toBe('這些點共線，無法決定平面');
    expect(r.lines).toEqual([]);
  });

  it('explains a zero-length segment', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', '線段 AB', 'B(0,0,0)');
    expect(measureOwn(s, segments(s)[0]).notice).toBe('長度為 0 的線段，沒有方向');
  });
});

describe('measureOwn names', () => {
  it('names segment endpoints with primes and digits correctly', () => {
    const s = build("A1(0,0,0)", "B'(1,0,0)", "線段 A1B'");
    expect(measureOwn(s, segments(s)[0]).lines.find((l) => l.label === '方向向量')!.steps[0]).toContain("B' − A1");
  });
});
