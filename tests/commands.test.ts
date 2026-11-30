import { describe, expect, it } from 'vitest';
import { runCommand } from '../src/model/commands';
import {
  EMPTY_SCENE,
  nextPointName,
  pointByName,
  removeObject,
  segments,
  vectorComponents,
  vectorLabel,
  vectors,
  type Scene,
} from '../src/model/scene';

function run(scene: Scene, ...inputs: string[]): Scene {
  return inputs.reduce((s, input) => {
    const r = runCommand(input, s);
    if (!r.ok) throw new Error(`"${input}" failed: ${r.error}`);
    return r.scene;
  }, scene);
}

function fail(scene: Scene, input: string): string {
  const r = runCommand(input, scene);
  if (r.ok) throw new Error(`"${input}" should have failed`);
  return r.error;
}

describe('point commands', () => {
  it('adds a point with expressions, keeping the original text', () => {
    const s = run(EMPTY_SCENE, 'A(1, sqrt(3), 1/2)');
    const a = pointByName(s, 'A')!;
    expect(a.coords.map((c) => c.value)).toEqual([1, Math.sqrt(3), 0.5]);
    expect(a.coords[1].src).toBe('sqrt(3)');
  });

  it('accepts "A = (…)", full-width input and auto-naming', () => {
    const s = run(EMPTY_SCENE, 'A = (0,0,0)', 'B（１，２，３）', '(4,5,6)');
    expect(pointByName(s, 'B')!.coords.map((c) => c.value)).toEqual([1, 2, 3]);
    expect(pointByName(s, 'C')!.coords.map((c) => c.value)).toEqual([4, 5, 6]);
  });

  it('updates an existing point instead of duplicating it', () => {
    const s = run(EMPTY_SCENE, 'A(1,2,3)', 'A(3,2,1)');
    expect(s.objects).toHaveLength(1);
    expect(pointByName(s, 'A')!.coords.map((c) => c.value)).toEqual([3, 2, 1]);
  });

  it('rejects bad coordinates with a helpful message', () => {
    expect(fail(EMPTY_SCENE, 'A(1,2)')).toContain('需要 3 個座標');
    expect(fail(EMPTY_SCENE, 'A(1,2,1/0)')).toContain('z 座標：不能除以 0');
    expect(fail(EMPTY_SCENE, 'O(1,2,3)')).toContain('原點');
  });

  it('skips O when auto-naming', () => {
    const names = 'ABCDEFGHIJKLMN'.split('').map((n) => `${n}(0,0,0)`);
    const s = run(EMPTY_SCENE, ...names);
    expect(nextPointName(s)).toBe('P');
  });
});

describe('vector commands', () => {
  const base = run(EMPTY_SCENE, 'A(1,2,3)', 'B(4,6,3)');

  it('creates vector AB from two points', () => {
    for (const input of ['AB', '向量AB', 'vec AB']) {
      const s = run(base, input);
      const v = vectors(s)[0];
      expect(vectorLabel(s, v)).toBe('AB');
      expect(vectorComponents(s, v)).toEqual([3, 4, 0]);
    }
  });

  it('creates and updates component vectors', () => {
    let s = run(base, 'u = (1, -1, 2)');
    expect(vectorComponents(s, vectors(s)[0])).toEqual([1, -1, 2]);
    s = run(s, 'u=(0,0,1)');
    expect(vectors(s)).toHaveLength(1);
    expect(vectorComponents(s, vectors(s)[0])).toEqual([0, 0, 1]);
  });

  it('reports missing points, duplicates and degenerate vectors', () => {
    expect(fail(base, 'AC')).toContain('找不到點 C');
    expect(fail(base, 'AA')).toContain('不能相同');
    expect(fail(run(base, 'AB'), 'AB')).toContain('已存在');
  });

  it('creates the origin O on demand for OA / 線段 OB', () => {
    const s = run(base, 'OA', '線段 OB');
    const o = pointByName(s, 'O')!;
    expect(o.coords.map((c) => c.value)).toEqual([0, 0, 0]);
    expect(vectorComponents(s, vectors(s)[0])).toEqual([1, 2, 3]);
    expect(s.objects.filter((x) => x.kind === 'point')).toHaveLength(3); // O created once
    expect(run(EMPTY_SCENE, 'O(0,0,0)').objects).toHaveLength(1);
  });

  it('keeps vector AB in sync when a point moves', () => {
    const s = run(base, 'AB', 'B(1,2,5)');
    expect(vectorComponents(s, vectors(s)[0])).toEqual([0, 0, 2]);
  });
});

describe('segments and removal', () => {
  const base = run(EMPTY_SCENE, 'A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)');

  it('adds segments and lines', () => {
    const s = run(base, '線段 AB', '直線 BC', 'seg CA');
    const segs = segments(s);
    expect(segs.map((x) => x.infinite)).toEqual([false, true, false]);
    expect(fail(s, '線段 BA')).toContain('已存在');
  });

  it('removing a point removes the vectors and segments built on it', () => {
    let s = run(base, 'AB', '線段 BC', 'u=(1,1,1)');
    s = removeObject(s, pointByName(s, 'B')!.id);
    expect(s.objects.map((o) => o.kind)).toEqual(['point', 'point', 'vector']);
  });

  it('adds planes, ordering the vertices into a simple polygon', () => {
    let s = run(base, 'D(1,1,0)', '平面 ABDC');
    const plane = s.objects.find((o) => o.kind === 'plane');
    expect(plane?.kind === 'plane' && plane.pointIds.length).toBe(4);
    expect(fail(s, '平面 ABCD')).toContain('已存在');
    s = run(s, 'E(2,0,0)', 'F(0,0,1)');
    expect(fail(s, '平面 ABE')).toContain('同一直線');
    expect(fail(s, '平面 ABCF')).toContain('不在同一個平面');
  });

  it('builds a plane when its first two points share coordinates', () => {
    const s = run(EMPTY_SCENE, 'P(1,1,0)', 'Q(1,1,0)', 'R(3,1,0)', 'S(1,4,0)');
    expect(runCommand('平面 PQRS', s).ok).toBe(true);
    const line = run(EMPTY_SCENE, 'P(0,0,0)', 'Q(0,0,0)', 'R(1,0,0)', 'S(2,0,0)');
    expect(fail(line, '平面 PQRS')).toContain('同一直線');
  });

  it('gives a hint for unknown input', () => {
    expect(fail(base, 'hello world')).toContain('看不懂');
    expect(fail(base, '   ')).toContain('請輸入內容');
  });
});

describe('trig unit feedback (QA-06)', () => {
  it('names degrees for coordinates and radians for equations when trig is used', () => {
    const p = runCommand('A(sin(30), 0, 0)', EMPTY_SCENE);
    expect(p.ok && p.message).toContain('度');
    const eq = runCommand('y = sin(x)', EMPTY_SCENE);
    expect(eq.ok && eq.message).toContain('弧度');
  });

  it('adds no unit note without trig', () => {
    const p = runCommand('A(1, 2, 3)', EMPTY_SCENE);
    expect(p.ok && p.message).toBe('已新增點 A');
  });
});

describe('coincident points (QA-27)', () => {
  it('refuses a line, segment or vector between two points at the same place', () => {
    const s = run(EMPTY_SCENE, 'A(1,1,1)', 'B(1,1,1)');
    expect(fail(s, '直線 AB')).toContain('座標相同');
    expect(fail(s, '線段 AB')).toContain('座標相同');
    expect(fail(s, 'AB')).toContain('座標相同');
  });
});

describe('specific hints for common typos (QA-23)', () => {
  it.each([
    ['a(1,2,3)', '大寫'],
    ['p1(1,2,3)', '大寫'],
    ['A(1,2,3', '右括號'],
    ['A[1,2,3]', '小括號'],
    ['線斷AB', '線段'],
    ['線段 A', '兩個點'],
    ['平面AB', '3 個點'],
  ])('%s → mentions %s', (input, hint) => {
    const msg = fail(EMPTY_SCENE, input);
    expect(msg).toContain(hint);
    expect(msg).not.toContain('看不懂');
  });

  it('accepts a 點 / 向量 prefix and a trailing ; or ,', () => {
    const s = run(EMPTY_SCENE, '點A(1,2,3)', 'B(0,0,1);', '向量 u=(1,2,3)', 'AB,');
    expect(pointByName(s, 'A')).toBeDefined();
    expect(pointByName(s, 'B')).toBeDefined();
    expect(vectors(s)).toHaveLength(2);
  });
});

describe('small command fixes (QA-40 / QA-43)', () => {
  it('reports 0 coordinates for A()', () => {
    expect(fail(EMPTY_SCENE, 'A()')).toContain('目前有 0 個');
  });

  it('keeps the typed point order in a plane name', () => {
    const s = run(EMPTY_SCENE, 'A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', 'D(1,1,0)');
    const r = runCommand('平面 ABDC', s);
    expect(r.ok && r.message).toBe('已新增平面 ABDC');
    const r2 = runCommand('平面 ABC', s);
    expect(r2.ok && r2.message).toBe('已新增平面 ABC');
  });
});

describe('equations with nothing to draw (QA-44)', () => {
  it('adds them but explains the empty screen', () => {
    for (const src of ['y = 1000', 'y = sqrt(-1 - x^2)']) {
      const r = runCommand(src, EMPTY_SCENE);
      expect(r.ok && r.message).toContain('沒有可畫出的點');
    }
    const ok = runCommand('y = x^2', EMPTY_SCENE);
    expect(ok.ok && ok.message).not.toContain('沒有可畫出的點');
  });
});
