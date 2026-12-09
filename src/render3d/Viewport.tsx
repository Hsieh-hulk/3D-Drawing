import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { isTouchPrimary } from '../ui/device';
import { FaceToolIcon, LineToolIcon, MeasureToolIcon, PlacePointIcon } from '../ui/icons';
import { MeasureTool } from '../ui/MeasureCard';
import { usePanelStore } from '../ui/panelTab';
import { SceneController } from './SceneController';
import { viewportRegistry } from './viewportRegistry';

export function Viewport() {
  const containerRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<SceneController | null>(null);
  /** The browser could not create a 2D canvas (blocked or out of memory): show a message instead. */
  const [unsupported, setUnsupported] = useState(false);
  const view = useAppStore((s) => s.view);
  const rotateSpeed = useAppStore((s) => s.rotateSpeed);
  const viewRequestId = useAppStore((s) => s.viewRequestId);
  const scene = useAppStore((s) => s.scene);
  const selectedId = useAppStore((s) => s.selectedId);
  const flash = useAppStore((s) => s.flash);
  const placeMode = useAppStore((s) => s.placeMode);
  const togglePlaceMode = useAppStore((s) => s.togglePlaceMode);
  const drawTool = useAppStore((s) => s.drawTool);
  const faceDraft = useAppStore((s) => s.faceDraft);
  const toolMessage = useAppStore((s) => s.toolMessage);
  const setDrawTool = useAppStore((s) => s.setDrawTool);
  const finishFace = useAppStore((s) => s.finishFace);
  const cancelFace = useAppStore((s) => s.cancelFace);

  // Success messages fade out on their own (errors stay until the next action replaces them).
  const [toastFading, setToastFading] = useState(false);
  useEffect(() => {
    setToastFading(false);
    if (!toolMessage?.ok) return;
    const fade = setTimeout(() => setToastFading(true), 2500);
    const clear = setTimeout(() => useAppStore.setState({ toolMessage: null }), 3100);
    return () => {
      clearTimeout(fade);
      clearTimeout(clear);
    };
  }, [toolMessage]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const store = useAppStore.getState;
    let controller: SceneController;
    try {
      controller = new SceneController(container, {
        onSelect: (id) => {
          const s = store();
          if (s.drawTool === 'measure') s.pickMeasure(id);
          else s.select(id);
          usePanelStore.getState().revealSelection(id, s);
        },
        onDragStart: () => store().beginDrag(),
        onDragMove: (id, pos) => store().movePointLive(id, pos),
        onDragCancel: () => store().cancelDrag(),
        onLabelMove: (id, off) => store().setLabelOffsetLive(id, off),
        onPlace: (pos) => store().addPointAt(pos),
        onConnect: (a, b) => store().connectPoints(a, b),
        onFaceVertex: (id) => store().toggleFaceVertex(id),
        onUserRotate: () => store().leavePreset(),
      });
    } catch {
      setUnsupported(true);
      return;
    }
    controllerRef.current = controller;
    viewportRegistry.current = controller;
    const state = store();
    controller.applySettings(state.view);
    controller.syncScene(state.scene, state.selectedId);
    controller.setPlaceMode(state.placeMode);
    controller.setDrawTool(state.drawTool, state.faceDraft);
    controller.setRotateSpeed(state.rotateSpeed);
    controller.goToPreset(state.view.preset, false);
    return () => {
      controller.dispose();
      controllerRef.current = null;
      if (viewportRegistry.current === controller) viewportRegistry.current = null;
    };
  }, []);

  // SceneController prevents default on pointerdown (so drags don't select text), which also keeps focus in
  // a text field the student just used. Release it, or Ctrl+Z / Delete would still go to that field.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const onDown = () => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || container.contains(el)) return;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) el.blur();
    };
    container.addEventListener('pointerdown', onDown, { capture: true });
    return () => container.removeEventListener('pointerdown', onDown, { capture: true });
  }, []);

  useEffect(() => {
    controllerRef.current?.applySettings(view);
  }, [view]);

  useEffect(() => {
    controllerRef.current?.setRotateSpeed(rotateSpeed);
  }, [rotateSpeed]);

  useEffect(() => {
    controllerRef.current?.syncScene(scene, selectedId);
  }, [scene, selectedId]);

  useEffect(() => {
    controllerRef.current?.setPlaceMode(placeMode);
  }, [placeMode]);

  useEffect(() => {
    controllerRef.current?.setDrawTool(drawTool, faceDraft);
  }, [drawTool, faceDraft]);

  useEffect(() => {
    controllerRef.current?.flash(flash?.id ?? null);
  }, [flash]);

  // Keyboard: Enter finishes the face, Backspace removes the last vertex, Escape cancels / leaves the tool.
  useEffect(() => {
    if (!drawTool) return;
    const onKey = (e: KeyboardEvent) => {
      // A modal dialog owns the keyboard. Its fields can sit in a shadow root (the feedback form), where
      // e.target is the host element, so the tag check below would not catch them.
      if (document.querySelector('dialog[open]')) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      const st = useAppStore.getState();
      if (e.key === 'Escape') {
        if (st.faceDraft.length > 0) st.cancelFace();
        else st.setDrawTool(null);
      } else if (drawTool === 'face' && e.key === 'Enter' && st.faceDraft.length >= 3) {
        e.preventDefault();
        st.finishFace();
      } else if (drawTool === 'face' && e.key === 'Backspace' && st.faceDraft.length > 0) {
        e.preventDefault();
        st.toggleFaceVertex(st.faceDraft[st.faceDraft.length - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawTool]);

  const hint =
    drawTool === 'measure'
      ? '點選物件來量測：點一個看它的數值，再點第二個比較・Esc 離開'
      : drawTool === 'line'
      ? '從一個點拖到另一個點就會連成線段・拖曳空白處旋轉'
      : drawTool === 'face'
        ? '依序點選平面的頂點，再點第一個點或按「完成」・Esc 取消'
        : placeMode
          ? '點空白處新增點・拖曳點移動・拖曳 x/y/z 手把沿軸移動'
          : isTouchPrimary()
            ? '拖曳旋轉・雙指縮放・拖曳點可移動・選取點後拖 x/y/z 手把'
            : '拖曳旋轉・滾輪縮放・拖曳點可移動・選取點後拖 x/y/z 手把';

  useEffect(() => {
    if (viewRequestId > 0) controllerRef.current?.goToPreset(useAppStore.getState().view.preset);
  }, [viewRequestId]);

  return (
    <div
      className="viewport"
      ref={containerRef}
      role="region"
      tabIndex={0}
      aria-label={`3D 繪圖區，共 ${scene.objects.length} 個物件。拖曳或按方向鍵旋轉視角，按 R 回到預設視角，物件也可在物件清單中編輯。`}
      onKeyDown={(e) => {
        // Only when the drawing itself has focus (not the tool buttons inside it).
        if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
        const step = (e.shiftKey ? 15 : 5) * (Math.PI / 180);
        const c = controllerRef.current;
        if (!c) return;
        if (e.key === 'ArrowLeft') c.rotateBy(-step, 0);
        else if (e.key === 'ArrowRight') c.rotateBy(step, 0);
        else if (e.key === 'ArrowUp') c.rotateBy(0, step);
        else if (e.key === 'ArrowDown') c.rotateBy(0, -step);
        else if (e.key === 'r' || e.key === 'R') useAppStore.getState().setPreset(useAppStore.getState().view.preset);
        else return;
        e.preventDefault();
      }}
    >
      {unsupported && (
        <p className="viewport-unsupported" role="alert">
          此瀏覽器無法使用 2D 畫布，請改用最新版 Chrome、Edge 或 Safari。
        </p>
      )}
      <div className="viewport-tools" role="group" aria-label="繪製工具">
        <button
          type="button"
          className={`btn place-btn${placeMode ? ' is-on' : ''}`}
          aria-pressed={placeMode}
          onClick={togglePlaceMode}
          title="放點：開啟後，點一下畫面空白處就會在 xy 平面上新增一個點"
        >
          <PlacePointIcon />
          <span>{placeMode ? '放點中' : '放點'}</span>
        </button>
        <button
          type="button"
          className={`btn place-btn${drawTool === 'line' ? ' is-on' : ''}`}
          aria-pressed={drawTool === 'line'}
          onClick={() => setDrawTool('line')}
          title="拉線：開啟後，從一個點拖到另一個點就會畫出線段"
        >
          <LineToolIcon />
          <span>拉線</span>
        </button>
        <button
          type="button"
          className={`btn place-btn${drawTool === 'face' ? ' is-on' : ''}`}
          aria-pressed={drawTool === 'face'}
          onClick={() => setDrawTool('face')}
          title="建面：開啟後，依序點選 3 個以上的點圍出平面"
        >
          <FaceToolIcon />
          <span>建面</span>
        </button>
        <button
          type="button"
          className={`btn place-btn${drawTool === 'measure' ? ' is-on' : ''}`}
          aria-pressed={drawTool === 'measure'}
          onClick={() => setDrawTool('measure')}
          title="量測：開啟後，直接在圖上點選物件量測距離與夾角"
        >
          <MeasureToolIcon />
          <span>量測</span>
        </button>
        {drawTool === 'face' && faceDraft.length > 0 && (
          <div className="face-actions">
            <button type="button" className="btn place-btn" onClick={() => finishFace()} disabled={faceDraft.length < 3}>
              完成（{faceDraft.length} 點）
            </button>
            <button type="button" className="btn place-btn" onClick={cancelFace}>
              取消
            </button>
          </div>
        )}
      </div>
      {drawTool === 'measure' && <MeasureTool />}
      {drawTool && drawTool !== 'measure' && toolMessage && (
        <p className={`viewport-toast ${toolMessage.ok ? 'is-ok' : 'is-error'}${toastFading ? ' is-fading' : ''}`} role="status">
          {toolMessage.text}
        </p>
      )}
      <p className="viewport-hint" aria-hidden="true">
        {hint}
      </p>
    </div>
  );
}
