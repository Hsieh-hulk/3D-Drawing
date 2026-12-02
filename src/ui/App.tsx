import { useEffect, useState } from 'react';
import { Viewport } from '../render3d/Viewport';
import { viewportRegistry } from '../render3d/viewportRegistry';
import { readStorage, writeStorage } from '../store/persistence';
import { useAppStore } from '../store/useAppStore';
import { confirmRemove } from './confirmRemove';
import { GuideCard } from './GuideCard';
import { DoubleChevronIcon } from './icons';
import { NavRail } from './NavRail';
import { ObjectPanel } from './ObjectPanel';
import { usePanelStore } from './panelTab';
import { Toolbar } from './Toolbar';
import { clampPanelWidth, parseStoredWidth } from './panelWidth';
import { ViewTools } from './ViewTools';

/** True when the keyboard is busy with a text field (shortcuts must not steal its keys). */
function typingInField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

export function App() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A modal dialog (export) owns the keyboard: shortcuts must not edit the scene behind it.
      if (document.querySelector('dialog[open]')) return;
      // Same for a non-modal dialog (the settings popover): Delete on one of its buttons must not remove the
      // selected object behind it.
      if ((e.target as Element | null)?.closest?.('[role="dialog"]')) return;
      const s = useAppStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      // Escape / Ctrl+Z while still holding a dragged point: cancel the drag and put the point back.
      if ((e.key === 'Escape' || (mod && e.key.toLowerCase() === 'z')) && viewportRegistry.current?.cancelDrag()) {
        e.preventDefault();
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !typingInField(e.target)) {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (mod && e.key.toLowerCase() === 'y' && !typingInField(e.target)) {
        e.preventDefault();
        s.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedId && !typingInField(e.target)) {
        e.preventDefault();
        const obj = s.scene.objects.find((o) => o.id === s.selectedId);
        // Same confirmation as the trash button when dependents would be removed too.
        if (obj && confirmRemove(s.scene, obj)) s.removeObject(obj.id);
      } else if (e.key === 'Escape' && !typingInField(e.target)) {
        if (s.placeMode) s.togglePlaceMode();
        else s.select(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const panelOpen = usePanelStore((s) => s.open);
  const togglePanel = usePanelStore((s) => s.toggleOpen);

  // Dragged panel width (px); null keeps the stylesheet's default.
  const [panelW, setPanelW] = useState<number | null>(() => {
    const stored = parseStoredWidth(readStorage('panel.width'));
    return stored === null ? null : clampPanelWidth(stored, window.innerWidth);
  });
  const setWidth = (w: number | null, save = true) => {
    const next = w === null ? null : clampPanelWidth(w, window.innerWidth);
    setPanelW(next);
    if (save) writeStorage('panel.width', next === null ? '' : String(next));
  };
  const currentWidth = () => document.querySelector('.panel')?.getBoundingClientRect().width ?? panelW ?? 340;
  // A saved width must still fit after the window shrinks.
  useEffect(() => {
    const onResize = () => setPanelW((w) => (w === null ? w : clampPanelWidth(w, window.innerWidth)));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const dragResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = currentWidth();
    const move = (ev: PointerEvent) => setWidth(startW + ev.clientX - startX, false);
    const up = (ev: PointerEvent) => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      setWidth(startW + ev.clientX - startX);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  return (
    <div className="app">
      <NavRail />
      <div className="app-main">
        <Toolbar />
        <div className={`workspace${panelOpen ? '' : ' is-panel-closed'}`} style={panelW === null ? undefined : ({ '--panel-w': `${panelW}px` } as React.CSSProperties)}>
          {/* Drawing column: the keyboard sits under the drawing only, so the object panel keeps its full height. */}
          <div className="stage-col">
            <main className="stage">
              <Viewport />
              <button
                type="button"
                className="vt-btn panel-toggle"
                aria-expanded={panelOpen}
                aria-label={panelOpen ? '收合輸入區' : '展開輸入區'}
                title={panelOpen ? '收合輸入區' : '展開輸入區'}
                onClick={togglePanel}
              >
                <DoubleChevronIcon left={panelOpen} />
              </button>
              <GuideCard />
              <ViewTools />
            </main>
            {/* Keyboard dock: QuickInput portals the on-screen keyboard here. */}
            <div className="kbd-dock" id="kbd-dock" />
          </div>
          <ObjectPanel />
          <div
            className="panel-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="調整輸入區寬度"
            aria-valuemin={280}
            aria-valuemax={560}
            aria-valuenow={Math.round(panelW ?? 340)}
            tabIndex={0}
            title="拖曳調整寬度，連點兩下還原"
            onPointerDown={dragResize}
            onDoubleClick={() => setWidth(null)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 48 : 16;
              if (e.key === 'ArrowLeft') setWidth(currentWidth() - step);
              else if (e.key === 'ArrowRight') setWidth(currentWidth() + step);
              else if (e.key === 'Home' || e.key === 'Escape') setWidth(null);
              else return;
              e.preventDefault();
            }}
          />
        </div>
      </div>
    </div>
  );
}
