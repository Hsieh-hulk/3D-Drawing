import { useState } from 'react';
import { points } from '../model/scene';
import { useAppStore } from '../store/useAppStore';
import { DuplicateNotice } from './DuplicateNotice';

/** Touch-friendly way to build vector AB / segment / line from two existing points without typing. */
export function ConnectForm() {
  const scene = useAppStore((s) => s.scene);
  const runCommand = useAppStore((s) => s.runCommand);
  const pts = points(scene);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [failure, setFailure] = useState<{ error: string; existingId?: string } | null>(null);

  if (pts.length < 2) return null;

  const names = pts.map((p) => p.name);
  const from = names.includes(a) ? a : names[0];
  const to = names.includes(b) && b !== from ? b : names.find((n) => n !== from)!;

  const run = (prefix: string) => {
    const r = runCommand(`${prefix}${from}${to}`);
    setFailure(r.ok ? null : r);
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
              setFailure(null);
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
              setFailure(null);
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
      {failure && (
        <p className="feedback is-error" role="alert">
          {failure.error}
          {failure.existingId && <DuplicateNotice id={failure.existingId} />}
        </p>
      )}
    </details>
  );
}
