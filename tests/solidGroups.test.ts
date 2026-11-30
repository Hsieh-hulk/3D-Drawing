import { beforeEach, describe, expect, it } from 'vitest';
import { runCommand } from '../src/model/commands';
import {
  EMPTY_SCENE,
  groupBySolid,
  isSolidVertex,
  planes,
  points,
  segments,
  solids,
  type Scene,
} from '../src/model/scene';
import { createSolid } from '../src/model/solids';
import { useAppStore } from '../src/store/useAppStore';
import { canRemove, removeConfirmMessage } from '../src/ui/confirmRemove';

function cubeScene(): Scene {
  const r = createSolid(EMPTY_SCENE, 'cube', { a: 2 });
  if (!r.ok) throw new Error(r.error);
  return r.scene;
}

function run(scene: Scene, input: string): Scene {
  const r = runCommand(input, scene);
  if (!r.ok) throw new Error(`"${input}" failed: ${r.error}`);
  return r.scene;
}

const nameOf = (scene: Scene, id: string) => points(scene).find((p) => p.id === id)!.name;

describe('groupBySolid', () => {
  it('puts vertices and objects built only on them under the solid', () => {
    let scene = cubeScene();
    const names = solids(scene)[0].vertexIds.map((id) => nameOf(scene, id));
    scene = run(scene, `平面 ${names[0]}${names[1]}${names[2]}`);
    scene = run(scene, `線段 ${names[0]}${names[2]}`);
    const { groups, grouped } = groupBySolid(scene);
    expect(groups).toHaveLength(1);
    expect(groups[0].vertices).toHaveLength(8);
    expect(groups[0].derived.map((o) => o.kind).sort()).toEqual(['plane', 'segment']);
    expect(grouped.size).toBe(8 + 2);
  });

  it('keeps objects that touch a free point at top level', () => {
    let scene = cubeScene();
    const vName = nameOf(scene, solids(scene)[0].vertexIds[0]);
    scene = run(scene, 'P(5,5,5)');
    scene = run(scene, `線段 ${vName}P`);
    const { groups, grouped } = groupBySolid(scene);
    expect(groups[0].derived).toHaveLength(0);
    expect(grouped.has(segments(scene)[0].id)).toBe(false);
    expect(grouped.has(points(scene).find((p) => p.name === 'P')!.id)).toBe(false);
  });

  it('lists vertices in the solid vertex order', () => {
    const scene = cubeScene();
    const g = groupBySolid(scene).groups[0];
    expect(g.vertices.map((v) => v.id)).toEqual(g.solid.vertexIds);
  });
});

describe('locked vertices and removal', () => {
  it('locks solid vertices but not free points', () => {
    let scene = cubeScene();
    const vid = solids(scene)[0].vertexIds[0];
    scene = run(scene, 'P(5,5,5)');
    expect(isSolidVertex(scene, vid)).toBe(true);
    expect(canRemove(scene, points(scene).find((p) => p.id === vid)!)).toBe(false);
    expect(canRemove(scene, points(scene).find((p) => p.name === 'P')!)).toBe(true);
  });

  it('mentions how many built objects go away with the solid', () => {
    let scene = cubeScene();
    const names = solids(scene)[0].vertexIds.map((id) => nameOf(scene, id));
    scene = run(scene, `平面 ${names[0]}${names[1]}${names[2]}`);
    expect(removeConfirmMessage(scene, solids(scene)[0])).toContain('1 個依它建立的物件');
  });
});

describe('store actions', () => {
  beforeEach(() => {
    useAppStore.setState({ scene: cubeScene(), past: [], future: [], selectedId: null });
  });
  const t = () => useAppStore.getState();

  it('refuses to delete a solid vertex', () => {
    const vid = solids(t().scene)[0].vertexIds[0];
    t().removeObject(vid);
    expect(t().scene.objects).toHaveLength(9);
    expect(t().past).toHaveLength(0);
  });

  it('deleting the solid also deletes its plane, and ungroup keeps everything visible', () => {
    const names = solids(t().scene)[0].vertexIds.map((id) => nameOf(t().scene, id));
    useAppStore.setState({ scene: run(t().scene, `平面 ${names[0]}${names[1]}${names[2]}`) });
    const solid = solids(t().scene)[0];
    t().removeObject(solid.id);
    expect(t().scene.objects).toHaveLength(0);
    t().undo();
    expect(t().scene.objects).toHaveLength(10);
  });

  it('ungroup turns edges into segments, keeps points, and is one undo step', () => {
    const solid = solids(t().scene)[0];
    t().ungroupSolid(solid.id);
    const scene = t().scene;
    expect(solids(scene)).toHaveLength(0);
    expect(points(scene)).toHaveLength(8);
    expect(segments(scene)).toHaveLength(12);
    expect(t().past).toHaveLength(1);
    // Vertices can now be deleted one by one.
    t().removeObject(points(scene)[0].id);
    expect(points(t().scene)).toHaveLength(7);
    t().undo();
    t().undo();
    expect(solids(t().scene)).toHaveLength(1);
  });

  it('ungroup turns coloured faces into planes and skips existing segments', () => {
    t().setSolidFaceColor(solids(t().scene)[0].id, 0, '#e9a23b');
    const solid = solids(t().scene)[0];
    const [i, j] = [solid.faces[0][0], solid.faces[0][1]];
    useAppStore.setState({
      scene: {
        objects: [
          ...t().scene.objects,
          { id: 'seg_x', kind: 'segment', color: '#000', visible: true, a: solid.vertexIds[j], b: solid.vertexIds[i], infinite: false },
        ],
      },
    });
    t().ungroupSolid(solid.id);
    expect(planes(t().scene)).toHaveLength(1);
    expect(planes(t().scene)[0].color).toBe('#e9a23b');
    expect(segments(t().scene)).toHaveLength(12);
  });
});
