import { useAppStore } from '../store/useAppStore';
import { usePanelStore } from './panelTab';

/** Next to an "already exists" message: jumps to the object that is already there. */
export function DuplicateNotice({ id }: { id: string }) {
  // Gone (undo, delete) → nothing to jump to.
  const target = useAppStore((s) => s.scene.objects.find((o) => o.id === id));
  const select = useAppStore((s) => s.select);
  const flashObject = useAppStore((s) => s.flashObject);
  const showTab = usePanelStore((s) => s.showTab);
  if (!target) return null;
  return (
    <>
      {!target.visible && '（目前隱藏中）'}
      <button
        type="button"
        className="btn btn-small dup-jump"
        onClick={() => {
          showTab('objects');
          select(id);
          flashObject(id);
        }}
      >
        查看 ›
      </button>
    </>
  );
}
