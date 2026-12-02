import { useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { CloseIcon } from './icons';

const EXAMPLE = 'A(1, 2, 3)';

/** First-time guide over an empty drawing: where to start, and one tap that does it. */
export function GuideCard() {
  const empty = useAppStore((s) => s.scene.objects.length === 0);
  const busy = useAppStore((s) => s.placeMode || s.drawTool !== null);
  const runCommand = useAppStore((s) => s.runCommand);
  const [dismissed, setDismissed] = useState(false);
  if (!empty || busy || dismissed) return null;
  return (
    <aside className="guide" aria-label="使用引導">
      <button type="button" className="guide-close" onClick={() => setDismissed(true)} aria-label="關閉引導">
        <CloseIcon size={18} />
      </button>
      <h2 className="guide-title">從這裡開始</h2>
      <p className="guide-text">
        在「輸入」分頁輸入 <code>{EXAMPLE}</code>，按「新增」就會畫出點 A。
      </p>
      <button type="button" className="btn btn-primary guide-try" onClick={() => runCommand(EXAMPLE)}>
        試試範例
      </button>
    </aside>
  );
}
