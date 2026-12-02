import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CommandResult } from '../src/model/commands';
import { EMPTY_SCENE, equations, planes, pointByName, segments, solids, vectors, type Scene } from '../src/model/scene';
import { createSolid } from '../src/model/solids';
import { FLASH_MS, useAppStore } from '../src/store/useAppStore';

function ok(r: CommandResult): Scene {
  if (!r.ok) throw new Error(r.error);
  return r.scene;
}

const run = (scene: Scene, ...inputs: string[]) => inputs.reduce((s, i) => ok(runCommand(i, s)), scene);

function rejected(r: CommandResult) {
  if (r.ok) throw new Error(`should have been rejected: ${r.message}`);
  return r;
}

describe('adding something that already exists', () => {
  it('rejects the same equation, ignoring spaces and case', () => {
    const s = run(EMPTY_SCENE, 'x = sin(y)');
    const r = rejected(runCommand('X=sin( y )', s));
    expect(r.error).toContain('已存在');
    expect(r.existingId).toBe(equations(s)[0].id);
    expect(equations(run(s, 'x = cos(y)'))).toHaveLength(2);
  });

  it('rejects a point with the same name and coordinates, but still updates new coordinates', () => {
    const s = run(EMPTY_SCENE, 'A(1, 1/2, 3)');
    expect(rejected(runCommand('A( 1,1/2 ,3)', s)).existingId).toBe(pointByName(s, 'A')!.id);
    expect(pointByName(run(s, 'A(1, 0.5, 3)'), 'A')!.coords[1].src).toBe('0.5');
    expect(pointByName(run(s, 'A(2, 2, 2)'), 'A')!.coords[0].value).toBe(2);
  });

  it('rejects the same component vector, but still updates new components', () => {
    const s = run(EMPTY_SCENE, 'u = (1, -1, 2)');
    expect(rejected(runCommand('u=(1,-1,2)', s)).existingId).toBe(vectors(s)[0].id);
    expect(vectors(run(s, 'u = (2, 0, 0)'))).toHaveLength(1);
  });

  it('rejects the origin once it exists', () => {
    const s = run(EMPTY_SCENE, 'O(0,0,0)');
    expect(rejected(runCommand('O(0,0,0)', s)).existingId).toBe(pointByName(s, 'O')!.id);
  });

  it('names the existing vector, segment, line and plane', () => {
    const s = run(EMPTY_SCENE, 'A(0,0,0)', 'B(1,0,0)', 'C(0,1,0)', 'AB', '線段 BC', '直線 AC', '平面 ABC');
    expect(rejected(runCommand('AB', s)).existingId).toBe(vectors(s)[0].id);
    expect(rejected(runCommand('線段 CB', s)).existingId).toBe(segments(s).find((x) => !x.infinite)!.id);
    expect(rejected(runCommand('直線 CA', s)).existingId).toBe(segments(s).find((x) => x.infinite)!.id);
    expect(rejected(runCommand('平面 CBA', s)).existingId).toBe(planes(s)[0].id);
  });

  it('rejects a solid template already standing in the same place', () => {
    const s = ok(createSolid(EMPTY_SCENE, 'cube', { a: 2 }));
    expect(rejected(createSolid(s, 'cube', { a: 2 })).existingId).toBe(solids(s)[0].id);
    expect(solids(ok(createSolid(s, 'cube', { a: 3 })))).toHaveLength(2);
    const vertex = pointByName(s, 'B')!.name;
    expect(solids(ok(createSolid(run(s, `${vertex}(7, 7, 7)`), 'cube', { a: 2 })))).toHaveLength(2);
  });
});

describe('flashing the existing object', () => {
  beforeEach(() => {
    useAppStore.setState({ scene: EMPTY_SCENE, past: [], future: [], flash: null });
  });

  it('flashes it without adding an undo step, then stops', () => {
    vi.useFakeTimers();
    const { runCommand: add } = useAppStore.getState();
    add('x = sin(y)');
    const r = add('x = sin(y)');
    const id = useAppStore.getState().scene.objects[0].id;
    expect(r).toMatchObject({ ok: false, existingId: id });
    expect(useAppStore.getState().flash?.id).toBe(id);
    expect(useAppStore.getState().past).toHaveLength(1);
    vi.advanceTimersByTime(FLASH_MS);
    expect(useAppStore.getState().flash).toBeNull();
    vi.useRealTimers();
  });

  it('restarts when asked again', () => {
    useAppStore.getState().flashObject('p1');
    const first = useAppStore.getState().flash!.nonce;
    useAppStore.getState().flashObject('p1');
    expect(useAppStore.getState().flash!.nonce).toBeGreaterThan(first);
  });
});
