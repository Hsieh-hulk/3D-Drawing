import { useEffect, useRef, useState } from 'react';
import { CloseIcon } from './icons';

// The anonymous feedback form (issue-desk) is a Web Component served by its own Worker.
const WIDGET_URL = 'https://issue-desk.hsieh-hulk.workers.dev/v1/issue-desk.js';
const PROJECT_ID = '3d-drawing';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'issue-desk': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { project: string };
    }
  }
}

// Loaded once, on the first open, so the drawing tool itself never waits for it.
let widgetLoad: Promise<unknown> | null = null;
function loadWidget(): Promise<unknown> {
  widgetLoad ??= import(/* @vite-ignore */ WIDGET_URL).catch((err: unknown) => {
    widgetLoad = null; // let the next open try again
    throw err;
  });
  return widgetLoad;
}

export function FeedbackDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      if (state === 'idle' || state === 'error') {
        setState('loading');
        loadWidget().then(
          () => setState('ready'),
          () => setState('error'),
        );
      }
    } else if (!open && d.open) d.close();
  }, [open, state]);

  // Stays mounted while closed (no backdrop-click close either), so a half-written report and the
  // edit / withdraw buttons after sending are not lost.
  return (
    <dialog ref={dialogRef} className="feedback-dialog" onClose={onClose} aria-labelledby="feedback-title">
      <div className="ex-header">
        <h2 id="feedback-title">意見回饋</h2>
        <button type="button" className="icon-btn close-btn" aria-label="關閉" title="關閉" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="feedback-body">
        <p className="ex-hint">匿名送出，不需要登入。送出後 30 分鐘內可以修改或撤回。</p>
        {state === 'loading' && <p className="ex-hint">表單載入中…</p>}
        {state === 'error' && (
          <p className="feedback is-error" role="alert">
            無法載入回饋表單，請檢查網路後關閉再開啟一次。
          </p>
        )}
        {state === 'ready' && <issue-desk project={PROJECT_ID} />}
      </div>
    </dialog>
  );
}
