import { useRef, useState } from 'react';
import { points } from '../model/scene';
import { useAppStore } from '../store/useAppStore';
import type { Feedback, useFadingFeedback } from './useFadingFeedback';

/** Touch-friendly way to build vector AB / segment / line from two existing points without typing. */
export function ConnectForm({ setFeedback }: Pick<ReturnType<typeof useFadingFeedback>, 'setFeedback'>) {
  const scene = useAppStore((s) => s.scene);
  const runCommand = useAppStore((s) => s.runCommand);
  const pts = points(scene);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  /** The error this form put on the pinned line, so it never clears someone else's message. */
  const failure = useRef<Feedback | null>(null);

  if (pts.length < 2) return null;

  const names = pts.map((p) => p.name);
  const from = names.includes(a) ? a : names[0];
  const to = names.includes(b) && b !== from ? b : names.find((n) => n !== from)!;

  const clearFailure = () => {
    const own = failure.current;
    failure.current = null;
    if (own) setFeedback((f) => (f === own ? null : f));
  };

  const run = (prefix: string) => {
    const r = runCommand(`${prefix}${from}${to}`);
    if (r.ok) return clearFailure();
    failure.current = { ok: false, text: r.error, existingId: r.existingId };
    setFeedback(failure.current);
  };

  return (
    <details className="connect">
      <summary>連接兩點</summary>
      <div className="connect-row">
        <label className="connect-label">
          從
          <select
            className="field select"
            value={from}
            onChange={(e) => {
              setA(e.target.value);
              clearFailure();
            }}
          >
            {names.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="connect-label">
          到
          <select
            className="field select"
            value={to}
            onChange={(e) => {
              setB(e.target.value);
              clearFailure();
            }}
          >
            {names
              .filter((n) => n !== from)
              .map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="connect-actions">
        <button type="button" className="btn btn-outline" onClick={() => run('')}>
          向量 {from}
          {to}
        </button>
        <button type="button" className="btn btn-outline" onClick={() => run('線段 ')}>
          線段
        </button>
        <button type="button" className="btn btn-outline" onClick={() => run('直線 ')}>
          直線
        </button>
      </div>
    </details>
  );
}
