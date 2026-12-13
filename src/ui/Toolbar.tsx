import { useRef, useState } from 'react';
import type { ViewSettings } from '../model/types';
import { useAppStore } from '../store/useAppStore';
import { ExportDialog } from './ExportDialog';
import { FeedbackDialog } from './FeedbackDialog';
import { ExportIcon, FeedbackIcon, HistoryIcon, RedoIcon, UndoIcon } from './icons';

const SNAPS: { value: ViewSettings['snap']; label: string }[] = [
  { value: 1, label: '1' },
  { value: 0.5, label: '0.5' },
  { value: 0, label: '關' },
];

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

export function Toolbar() {
  const view = useAppStore((s) => s.view);
  const setSnap = useAppStore((s) => s.setSnap);
  const placeMode = useAppStore((s) => s.placeMode);
  const canUndo = useAppStore((s) => s.past.length > 0);
  const canRedo = useAppStore((s) => s.future.length > 0);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const [exportOpen, setExportOpen] = useState(false);
  const exportBtnRef = useRef<HTMLButtonElement>(null);
  const closeExport = () => {
    setExportOpen(false);
    // Return focus to the button that opened the dialog (keyboard / screen-reader users).
    requestAnimationFrame(() => exportBtnRef.current?.focus());
  };
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const feedbackBtnRef = useRef<HTMLButtonElement>(null);
  const closeFeedback = () => {
    setFeedbackOpen(false);
    requestAnimationFrame(() => feedbackBtnRef.current?.focus());
  };

  return (
    <header className="toolbar">
      <div className="toolbar-left">
        <div className="toolbar-brand">
          <h1 className="toolbar-title">空間向量繪圖</h1>
          <div className="segmented" role="group" aria-label="復原與重做">
            <button type="button" className="btn btn-icon" onClick={undo} disabled={!canUndo} aria-label="復原" title={`復原（${MOD}Z）`}>
              <UndoIcon />
            </button>
            <button type="button" className="btn btn-icon" onClick={redo} disabled={!canRedo} aria-label="重做" title={`重做（${MOD}Shift+Z）`}>
              <RedoIcon />
            </button>
          </div>
        </div>
        {placeMode && (
          <div className="toolbar-snap">
            <div className="segmented segmented--labelled" role="group" aria-label="拖曳吸附">
              <span className="segmented-label" aria-hidden="true">
                吸附
              </span>
              {SNAPS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  className="btn"
                  aria-pressed={view.snap === s.value}
                  aria-label={s.value === 0 ? '不吸附' : `吸附到 ${s.label}`}
                  onClick={() => setSnap(s.value)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="toolbar-actions">
        <button ref={exportBtnRef} type="button" className="btn btn-primary toolbar-export" onClick={() => setExportOpen(true)}>
          <ExportIcon />
          匯出
        </button>
        <ExportDialog open={exportOpen} onClose={closeExport} />
        <button
          type="button"
          className="btn btn-icon toolbar-feedback"
          onClick={() => void (document.getElementById('release-notice') as (HTMLElement & { open?(): Promise<void> }) | null)?.open?.()}
          aria-label="更新紀錄"
          title="更新紀錄"
        >
          <HistoryIcon />
        </button>
        <button
          ref={feedbackBtnRef}
          type="button"
          className="btn btn-icon toolbar-feedback"
          onClick={() => setFeedbackOpen(true)}
          aria-label="意見回饋"
          title="意見回饋"
        >
          <FeedbackIcon />
        </button>
        <FeedbackDialog open={feedbackOpen} onClose={closeFeedback} />
      </div>
    </header>
  );
}
