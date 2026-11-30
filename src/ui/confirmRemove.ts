import { dependentsOf, groupBySolid, isSolidVertex, objectName, type Scene, type SceneObject } from '../model/scene';

/**
 * Confirmation text for deleting an object that takes other objects with it, or null when nothing else
 * is affected. Shared by the trash button and the Delete/Backspace shortcut so both behave the same.
 */
export function removeConfirmMessage(scene: Scene, obj: SceneObject): string | null {
  const name = objectName(scene, obj);
  if (obj.kind === 'point') {
    const deps = dependentsOf(scene, obj.id);
    return deps.length > 0 ? `刪除${name} 也會一併刪除以它建立的 ${deps.length} 個物件，確定嗎？` : null;
  }
  if (obj.kind === 'solid') {
    const kids = groupBySolid(scene).groups.find((g) => g.solid.id === obj.id)?.derived.length ?? 0;
    const extra = kids > 0 ? `、${kids} 個依它建立的物件` : '';
    return `刪除${name} 會一併刪除其頂點${extra}（仍被其他物件使用的頂點會保留）；想保留內容請改用「拆解」。確定嗎？`;
  }
  return null;
}

/** Vertices of a solid are locked: delete the solid or ungroup it first. */
export function canRemove(scene: Scene, obj: SceneObject): boolean {
  return !(obj.kind === 'point' && isSolidVertex(scene, obj.id));
}

/** True when the object may be removed (no dependents, or the student confirmed). */
export function confirmRemove(
  scene: Scene,
  obj: SceneObject,
  confirmFn: (message: string) => boolean = (m) => window.confirm(m),
): boolean {
  if (!canRemove(scene, obj)) return false;
  const msg = removeConfirmMessage(scene, obj);
  return msg === null || confirmFn(msg);
}
