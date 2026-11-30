import { useState } from 'react';
import { compareTargets, isMeasurable, measureOwn, measurePair, type Measurable, type MeasureResult } from '../model/measure';
import { useAppStore } from '../store/useAppStore';

/** Shared by every card while the page is open: once opened, the working stays open across selections. */
let stepsOpen = false;

function Lines({ r, open }: { r: MeasureResult; open: boolean }) {
  return (
    <>
      {r.notice && <p className="measure-notice">{r.notice}</p>}
      {r.lines.map((l) => (
        <div key={l.label} className="measure-line">
          <div className="measure-row">
            <span className="measure-label">{l.label}</span>
            <span className="measure-result">{l.result}</span>
          </div>
          {open && l.steps.length > 0 && (
            <ol className="measure-steps">
              {l.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          )}
        </div>
      ))}
    </>
  );
}

/** Info card under the selected row: the object's own measurements, plus one chosen comparison. */
export function MeasureCard({ obj }: { obj: Measurable }) {
  const scene = useAppStore((s) => s.scene);
  const [open, setOpen] = useState(stepsOpen);
  const [targetId, setTargetId] = useState<string | null>(null);
  const own = measureOwn(scene, obj);
  const targets = compareTargets(scene, obj);
  // A chosen target that was deleted (or no longer fits) falls back to the first one.
  const target = targets.find((t) => t.id === targetId) ?? targets[0];
  const other = target ? scene.objects.find((o) => o.id === target.id) : undefined;
  const pair = other && isMeasurable(other) ? measurePair(scene, obj, other) : null;
  const hasSteps = [...own.lines, ...(pair?.lines ?? [])].some((l) => l.steps.length > 0);

  return (
    <div className="measure-card" aria-label="量測">
      <Lines r={own} open={open} />
      {target && (
        <div className="measure-compare">
          <label className="measure-target">
            <span className="measure-label">和</span>
            <select className="field select" aria-label="比較對象" value={target.id} onChange={(e) => setTargetId(e.target.value)}>
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          {pair && <Lines r={pair} open={open} />}
        </div>
      )}
      {hasSteps && (
        <button
          type="button"
          className="btn btn-small btn-ghost measure-toggle"
          aria-expanded={open}
          onClick={() => {
            stepsOpen = !open;
            setOpen(stepsOpen);
          }}
        >
          {open ? '收起算式' : '算式'}
        </button>
      )}
    </div>
  );
}
