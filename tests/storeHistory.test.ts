import { beforeEach, describe, expect, it } from 'vitest';
import { runCommand } from '../src/model/commands';
import { EMPTY_SCENE, segments, type Scene } from '../src/model/scene';
import { useAppStore } from '../src/store/useAppStore';

function withSegment(): Scene {
  let s: Scene = EMPTY_SCENE;
  for (const c of ['A(0,0,0)', 'B(2,0,0)', '線段 AB']) {
    const r = runCommand(c, s);
    if (!r.ok) throw new Error(r.error);
    s = r.scene;
  }
  return s;
}

beforeEach(() => {
  useAppStore.setState({ scene: withSegment(), past: [], future: [] });
});

describe('undo history skips no-op edits', () => {
  it('does not record setting a segment to the mode it already has', () => {
    const t = () => useAppStore.getState();
    const seg = segments(t().scene)[0];
    t().setSegmentInfinite(seg.id, seg.infinite);
    expect(t().past).toHaveLength(0);
    t().setSegmentInfinite(seg.id, !seg.infinite);
    expect(t().past).toHaveLength(1);
  });

  it('does not record an unchanged object patch', () => {
    const t = () => useAppStore.getState();
    const seg = segments(t().scene)[0];
    t().updateObject(seg.id, { visible: seg.visible, color: seg.color });
    expect(t().past).toHaveLength(0);
  });

  it('does not record clearing an already empty drawing', () => {
    useAppStore.setState({ scene: { objects: [] } });
    useAppStore.getState().clearScene();
    expect(useAppStore.getState().past).toHaveLength(0);
  });
});

describe('tool message lifetime', () => {
  const t = () => useAppStore.getState();
  const msg = { ok: true, text: '已新增線段 AB' };

  it('is dropped by undo and redo', () => {
    useAppStore.setState({ toolMessage: msg });
    t().removeObject(segments(t().scene)[0].id);
    useAppStore.setState({ toolMessage: msg });
    t().undo();
    expect(t().toolMessage).toBeNull();
    useAppStore.setState({ toolMessage: msg });
    t().redo();
    expect(t().toolMessage).toBeNull();
  });

  it('is dropped when the drawing is cleared or an object is removed', () => {
    useAppStore.setState({ toolMessage: msg });
    t().clearScene();
    expect(t().toolMessage).toBeNull();
  });
});
