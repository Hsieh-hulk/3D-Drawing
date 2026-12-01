import { useEffect, useState } from 'react';
import { canMeasurePair, compareTargets, isMeasurable, measureOwn, measurePair, type Measurable, type MeasureResult } from '../model/measure';
import { overlayHighlight, overlayOwn, overlayPair, type Overlay } from '../model/measureOverlay';
import { objectName } from '../model/scene';
import { splitVectorNames } from './mathText';
import { viewportRegistry } from '../render3d/viewportRegistry';
import { useAppStore } from '../store/useAppStore';

/** Shared by every card while the page is open: once opened, the working stays open across selections. */
let stepsOpen = false;

/** Shows `items` on the figure while the calling component is mounted. */
function useFigureOverlay(items: Overlay[]) {
  useEffect(() => {
    viewportRegistry.current?.setMeasureOverlay(items);
  });
  useEffect(() => () => viewportRegistry.current?.setMeasureOverlay([]), []);
}

/** One line of working, with vector names drawn with an arrow above them. */
function MathText({ text }: { text: string }) {
  return (
    <>
      {splitVectorNames(text).map((p, i) =>
        p.vec ? (
          <span key={i} className="vec-name">
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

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
                <li key={i}>
                  <MathText text={s} />
                </li>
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
  useFigureOverlay([...overlayOwn(scene, obj), ...(other && isMeasurable(other) && pair ? overlayPair(scene, obj, other) : [])]);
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

/** Floating card of the measure tool: tap one object for its own measurements, a second to compare. */
export function MeasureTool() {
  const scene = useAppStore((s) => s.scene);
  const ids = useAppStore((s) => s.measureIds);
  const pick = useAppStore((s) => s.pickMeasure);
  const [open, setOpen] = useState(stepsOpen);
  const picked = ids
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is Measurable => !!o && isMeasurable(o));
  const [a, b] = picked;
  const own = a ? measureOwn(scene, a) : null;
  const pair = a && b && canMeasurePair(a, b) ? measurePair(scene, a, b) : null;
  useFigureOverlay([
    ...picked.flatMap((o) => overlayHighlight(scene, o)),
    ...(a && !b ? overlayOwn(scene, a) : []),
    ...(a && b && pair ? overlayPair(scene, a, b) : []),
  ]);
  const result = pair ?? own;
  const hasSteps = !!result?.lines.some((l) => l.steps.length > 0);

  return (
    <div className="measure-tool" role="group" aria-label="量測工具">
      <div className="measure-tool-head">
        <strong>
          {picked.length === 0 ? '點選第一個物件' : picked.map((o) => objectName(scene, o)).join('  與  ')}
        </strong>
        {picked.length > 0 && (
          <button type="button" className="btn btn-small btn-ghost" onClick={() => pick(null)}>
            重選
          </button>
        )}
      </div>
      {picked.length === 1 && own && (
        <>
          <Lines r={own} open={open} />
          <p className="measure-hint">再點第二個物件來比較</p>
        </>
      )}
      {picked.length === 2 &&
        (pair && (pair.lines.length > 0 || pair.notice) ? (
          <Lines r={pair} open={open} />
        ) : (
          <p className="measure-notice">這兩種物件之間沒有可量的距離或夾角，請再點另一個物件。</p>
        ))}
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
