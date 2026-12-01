import { describe, expect, it } from 'vitest';
import { runCommand } from '../src/model/commands';
import { compareTargets, measureOwn, measurePair, type Measurable, type MeasureResult } from '../src/model/measure';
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
    expect(len.steps).toContain('|u→| = √(1² + 2² + 2²)');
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

const P = (s: Scene, n: string) => pointByName(s, n)! as Measurable;
const V = (s: Scene, n: string) => vectorByName(s, n)! as Measurable;
const PL = (s: Scene, i = 0) => planes(s)[i] as Measurable;
const SG = (s: Scene, i = 0) => segments(s)[i] as Measurable;

describe('measurePair: points', () => {
  it('point to point distance', () => {
    const s = build('P(1,2,3)', 'Q(4,6,3)');
    expect(line(measurePair(s, P(s, 'P'), P(s, 'Q')), '距離').result).toBe('5');
  });

  it('point to plane distance with substituted working', () => {
    const s = build('A(1,0,0)', 'B(0,1,0)', 'C(0,0,1)', '平面 ABC', 'P(1,1,1)');
    const d = line(measurePair(s, P(s, 'P'), PL(s)), '距離');
    expect(d.result).toBe('2√3/3');
    expect(d.steps.join('\n')).toContain('|1 + 1 + 1 - 1|');
    // Plane → point gives the same distance.
    expect(line(measurePair(s, PL(s), P(s, 'P')), '距離').result).toBe('2√3/3');
  });

  it('point to line distance', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', '直線 AB', 'P(0,1,0)', 'R(3,0,0)');
    expect(line(measurePair(s, P(s, 'P'), SG(s)), '距離').result).toBe('1');
    expect(line(measurePair(s, P(s, 'R'), SG(s)), '距離').result).toBe('0');
  });

  it('point on a plane is at distance 0', () => {
    const s = build('A(1,0,0)', 'B(0,1,0)', 'C(0,0,1)', '平面 ABC', 'P(0.5,0.5,0)');
    expect(line(measurePair(s, P(s, 'P'), PL(s)), '距離').result).toBe('0');
  });
});

describe('measurePair: vectors', () => {
  it('dot product, special angle and cross product', () => {
    const s = build('u = (1,0,0)', 'v = (1,1,0)');
    const r = measurePair(s, V(s, 'u'), V(s, 'v'));
    expect(line(r, '內積').result).toBe('1');
    expect(line(r, '夾角').result).toBe('45°');
    expect(line(r, '外積').result).toBe('(0, 0, 1)');
  });

  it('non-special angle shows arccos working', () => {
    const s = build('u = (1,2,2)', 'v = (2,0,1)');
    const r = measurePair(s, V(s, 'u'), V(s, 'v'));
    expect(line(r, '內積').result).toBe('4');
    const a = line(r, '夾角');
    expect(a.result).toBe('53.4°');
    expect(a.steps).toContain('θ = arccos(0.5963) ≈ 53.4°');
  });

  it('opposite vectors are 180° apart', () => {
    const s = build('u = (1,0,0)', 'w = (-1,0,0)');
    expect(line(measurePair(s, V(s, 'u'), V(s, 'w')), '夾角').result).toBe('180°');
  });

  it('zero vector gets a notice', () => {
    const s = build('z = (0,0,0)', 'u = (1,0,0)');
    expect(measurePair(s, V(s, 'z'), V(s, 'u')).notice).toBe('零向量，沒有方向，無法計算夾角');
  });

  it('vector against a plane', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC', 'u = (0,0,1)');
    expect(line(measurePair(s, V(s, 'u'), PL(s)), '夾角').result).toBe('90°');
  });
});

describe('compareTargets', () => {
  it('offers only sensible partners', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC', 'P(1,1,1)', 'u = (1,0,0)');
    const labels = compareTargets(s, P(s, 'P')).map((t) => t.label);
    expect(labels).toContain('平面 ABC');
    expect(labels).toContain('點 A');
    expect(labels).not.toContain('點 P');
    expect(labels.some((l) => l.startsWith('向量'))).toBe(false);
  });
});

const labels = (r: MeasureResult) => r.lines.map((l) => `${l.label}=${l.result}`);

describe('measurePair: lines and planes', () => {
  it('parallel lines', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', 'D(1,1,0)', '直線 AB', '直線 CD');
    expect(labels(measurePair(s, SG(s, 0), SG(s, 1)))).toEqual(['位置關係=平行', '夾角=0°', '距離=1']);
  });

  it('lines sharing an endpoint intersect', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '線段 AB', '線段 AC');
    expect(labels(measurePair(s, SG(s, 0), SG(s, 1)))).toEqual(['位置關係=相交', '夾角=90°', '距離=0']);
  });

  it('skew lines with their distance', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'E(0,1,1)', 'F(0,2,1)', '直線 AB', '直線 EF');
    expect(labels(measurePair(s, SG(s, 0), SG(s, 1)))).toEqual(['位置關係=歪斜', '夾角=90°', '距離=1']);
  });

  it('coincident lines', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'H(2,0,0)', '直線 AB', '直線 AH');
    expect(labels(measurePair(s, SG(s, 0), SG(s, 1)))).toEqual(['位置關係=重合', '夾角=0°']);
  });

  it('line against a plane: angle via arcsin', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC', 'G(1,1,1)', '線段 AG');
    const r = measurePair(s, SG(s), PL(s));
    expect(line(r, '夾角').result).toBe('35.26°');
    expect(line(r, '夾角').steps.join('\n')).toContain('arcsin');
  });

  it('line parallel to a plane, and a line lying in it', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC', 'J(0,0,1)', 'K(1,0,1)', '直線 JK', '直線 BC');
    expect(labels(measurePair(s, SG(s, 0), PL(s)))).toEqual(['位置關係=平行', '距離=1']);
    expect(labels(measurePair(s, SG(s, 1), PL(s)))).toEqual(['位置關係=在平面上', '距離=0']);
  });

  it('plane against plane', () => {
    const s = build(
      'A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', '平面 ABC', // z = 0
      'D(0,0,1)', '平面 ACD', // x = 0
      'E(0,0,2)', 'F(1,0,2)', 'G(0,1,2)', '平面 EFG', // z = 2
      'H(1,0,-1)', '平面 ACH', // x + z = 0
    );
    expect(line(measurePair(s, PL(s, 0), PL(s, 1)), '夾角').result).toBe('90°');
    expect(labels(measurePair(s, PL(s, 0), PL(s, 2)))).toEqual(['位置關係=平行', '距離=2']);
    expect(line(measurePair(s, PL(s, 0), PL(s, 3)), '夾角').result).toBe('45°');
  });
});

describe('review fixes', () => {
  it('plane working uses full point names with primes', () => {
    const s = build("A'(1,0,0)", "B'(0,1,0)", "C'(0,0,1)", "平面 A'B'C'");
    const r = measureOwn(s, PL(s));
    expect(line(r, '法向量').steps[0]).toContain("A'B'→ × A'C'→");
    expect(line(r, '方程式').steps[0]).toContain("代入 A'");
  });

  it('point to a finite segment says the distance is to its line', () => {
    const s = build('A(0,0,0)', 'B(1,0,0)', '線段 AB', 'P(3,1,0)');
    const d = line(measurePair(s, P(s, 'P'), SG(s)), '距離');
    expect(d.result).toBe('1');
    expect(d.steps[0]).toContain('以線段 AB 所在直線計算');
  });

  it('negative factors are bracketed in dot and cross working', () => {
    const s = build('u = (1,-1,0)', 'v = (1,1,1)', 'p = (1,-2,3)', 'q = (-1,0,2)');
    expect(line(measurePair(s, V(s, 'u'), V(s, 'v')), '內積').steps[0]).toBe('u→·v→ = 1·1 + (-1)·1 + 0·1');
    const c = line(measurePair(s, V(s, 'p'), V(s, 'q')), '外積').steps[0];
    expect(c).toContain('(-2)·2 − 3·0');
    expect(c).not.toMatch(/·-|− -/);
  });
});
