import { NO_INSETS, type Insets } from '../render3d/fit';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { viewportRegistry } from '../render3d/viewportRegistry';
import { VIEW_PRESET_LABELS } from '../model/viewPresets';
import { ROTATE_SPEED_MAX, ROTATE_SPEED_MIN, ROTATE_SPEED_STEP } from '../store/persistence';
import { useAppStore } from '../store/useAppStore';
import { coordsValue, points, vectorEndpoints, vectors } from '../model/scene';
import type { Vec3 } from '../model/types';
import { CubeIcon, FitIcon, MinusIcon, PlusIcon, TopViewIcon, WrenchIcon } from './icons';

const ZOOM_STEP = 1.25;
/** Gap between the settings popover and the window edges. */
const POPOVER_EDGE_PX = 12;
/** Below the trigger needs at least this much room; otherwise the popover starts at the top of the window. */
const POPOVER_MIN_BELOW_PX = 240;

interface PopoverPos {
  top: number;
  right: number;
  maxHeight: number;
}

/**
 * Where the settings popover goes: under the trigger, right-aligned with it. It is portalled to <body> (the
 * drawing area clips its children), so on a short drawing area it may use the whole window height.
 */
function popoverPos(trigger: HTMLElement): PopoverPos {
  const r = trigger.getBoundingClientRect();
  const vh = window.innerHeight;
  const below = r.bottom + 8;
  const top = vh - below - POPOVER_EDGE_PX >= POPOVER_MIN_BELOW_PX ? below : POPOVER_EDGE_PX;
  return {
    top,
    right: Math.max(POPOVER_EDGE_PX, document.documentElement.clientWidth - r.right),
    maxHeight: Math.max(120, vh - top - POPOVER_EDGE_PX),
  };
}

/** Floating tool cluster at the top-right of the drawing: view presets, settings and zoom. */
export function ViewTools() {
  const view = useAppStore((s) => s.view);
  const setPreset = useAppStore((s) => s.setPreset);
  const toggleGrid = useAppStore((s) => s.toggleGrid);
  const toggleTickLabels = useAppStore((s) => s.toggleTickLabels);
  const togglePointCoords = useAppStore((s) => s.togglePointCoords);
  const toggleHiddenLines = useAppStore((s) => s.toggleHiddenLines);
  const rotateSpeed = useAppStore((s) => s.rotateSpeed);
  const setRotateSpeed = useAppStore((s) => s.setRotateSpeed);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<PopoverPos | null>(null);

  // Place the popover before it is painted, and follow resizes / rotation / scrolling.
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      if (triggerRef.current) setPos(popoverPos(triggerRef.current));
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // The popover lives in <body> (portal), so "inside" means the tool cluster or the popover.
    const isInside = (n: Node | null) => !!n && (!!rootRef.current?.contains(n) || !!popoverRef.current?.contains(n));
    // Keyboard users land inside the settings, and get back to the trigger on Escape.
    popoverRef.current?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (!isInside(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // closing the settings must not also clear the selection (App's Escape)
      const inside = isInside(document.activeElement);
      setOpen(false);
      if (inside) triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  /**
   * Strips of the drawing covered by the floating buttons, toolbars and the hint, so fitted objects stay clear
   * of them. Each element reserves the thinnest edge strip that reaches it.
   */
  const overlayInsets = (): Insets => {
    const vp = document.querySelector('.viewport');
    if (!vp) return NO_INSETS;
    const box = vp.getBoundingClientRect();
    const insets = { ...NO_INSETS };
    const els = [
      ...vp.querySelectorAll('.viewport-tools > *, .viewport-hint, .viewport-toast, .measure-tool'),
      ...(rootRef.current?.querySelectorAll('button') ?? []),
    ];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const depth: Insets = { top: r.bottom - box.top, bottom: box.bottom - r.top, left: r.right - box.left, right: box.right - r.left };
      const edge = (Object.keys(depth) as (keyof Insets)[]).reduce((a, k) => (depth[k] < depth[a] ? k : a));
      insets[edge] = Math.max(insets[edge], depth[edge] + 8);
    }
    return insets;
  };
  /** Room for point labels around the outermost points: name only, or name plus "(x, y, z)" text. */
  const labelPad = (withCoords: boolean) => (withCoords ? { x: 80, y: 30 } : { x: 28, y: 24 });
  const zoom = (f: number) => viewportRegistry.current?.zoomBy(f);
  /** Frames every visible point and vector (objects far outside the view are found again). */
  const fitAll = () => {
    const { scene, view: v } = useAppStore.getState();
    const pts: Vec3[] = points(scene)
      .filter((p) => p.visible)
      .map((p) => coordsValue(p.coords));
    for (const vec of vectors(scene)) {
      const e = vec.visible ? vectorEndpoints(scene, vec) : null;
      if (e) pts.push(e.start, e.end);
    }
    const R = v.axisRange;
    viewportRegistry.current?.fitTo(pts.length > 0 ? [...pts, [0, 0, 0]] : [[-R, -R, -R], [R, R, R]], overlayInsets(), labelPad(v.showPointCoords));
  };

  return (
    <div className="view-tools" ref={rootRef}>
      <div className="view-tools-row">
        <div className="view-tools-group" role="group" aria-label="視角">
          <button
            type="button"
            className="vt-btn"
            aria-pressed={view.preset === 'textbook'}
            aria-label={VIEW_PRESET_LABELS.textbook}
            title={VIEW_PRESET_LABELS.textbook}
            onClick={() => setPreset('textbook')}
          >
            <CubeIcon />
          </button>
          <button
            type="button"
            className="vt-btn"
            aria-pressed={view.preset === 'top'}
            aria-label="上視圖（X、Y）"
            title="上視圖（X、Y）"
            onClick={() => setPreset('top')}
          >
            <TopViewIcon />
          </button>
        </div>
        <button
          type="button"
          ref={triggerRef}
          className="vt-btn vt-btn--solo"
          aria-expanded={open}
          aria-label="設定"
          title="設定"
          onClick={() => setOpen((o) => !o)}
        >
          <WrenchIcon />
        </button>
      </div>

      {open &&
        createPortal(
          <div
            className="settings-popover"
            role="dialog"
            aria-label="設定"
            ref={popoverRef}
            style={
              pos
                ? ({ '--pop-top': `${pos.top}px`, '--pop-right': `${pos.right}px`, '--pop-max': `${pos.maxHeight}px` } as CSSProperties)
                : undefined
            }
          >
            <h2 className="settings-title">顯示</h2>
            <div className="segmented segmented--wrap" role="group" aria-label="顯示">
              <button type="button" className="btn" aria-pressed={view.showGrid} onClick={toggleGrid}>
                網格
              </button>
              <button type="button" className="btn" aria-pressed={view.showTickLabels} onClick={toggleTickLabels}>
                刻度數字
              </button>
              <button type="button" className="btn" aria-pressed={view.showPointCoords} onClick={togglePointCoords}>
                座標標籤
              </button>
              <button type="button" className="btn" aria-pressed={view.showHiddenLines} onClick={toggleHiddenLines} title="被遮住的邊以虛線顯示">
                虛線
              </button>
            </div>
            <h2 className="settings-title">其他視角</h2>
            <div className="segmented segmented--wrap" role="group" aria-label="其他視角">
              {(['front', 'right'] as const).map((p) => (
                <button key={p} type="button" className="btn" aria-pressed={view.preset === p} onClick={() => setPreset(p)}>
                  {VIEW_PRESET_LABELS[p]}
                </button>
              ))}
            </div>
            <h2 className="settings-title">
              <label htmlFor="rotate-speed">旋轉靈敏度</label>
            </h2>
            <div className="rotate-speed" role="group" aria-label="旋轉靈敏度">
              <button
                type="button"
                className="btn rotate-speed-step"
                aria-label="降低旋轉靈敏度"
                disabled={rotateSpeed <= ROTATE_SPEED_MIN}
                onClick={() => setRotateSpeed(rotateSpeed - ROTATE_SPEED_STEP)}
              >
                −
              </button>
              <input
                id="rotate-speed"
                className="rotate-speed-input"
                type="range"
                min={ROTATE_SPEED_MIN}
                max={ROTATE_SPEED_MAX}
                step={ROTATE_SPEED_STEP}
                value={rotateSpeed}
                onChange={(e) => setRotateSpeed(Number(e.target.value))}
              />
              <button
                type="button"
                className="btn rotate-speed-step"
                aria-label="提高旋轉靈敏度"
                disabled={rotateSpeed >= ROTATE_SPEED_MAX}
                onClick={() => setRotateSpeed(rotateSpeed + ROTATE_SPEED_STEP)}
              >
                +
              </button>
              <output className="rotate-speed-value" htmlFor="rotate-speed">
                {rotateSpeed.toFixed(1)}
              </output>
            </div>
          </div>,
          document.body,
        )}

      <div className="view-tools-group view-tools-zoom" role="group" aria-label="縮放">
        <button type="button" className="vt-btn" aria-label="放大" title="放大" onClick={() => zoom(ZOOM_STEP)}>
          <PlusIcon />
        </button>
        <button type="button" className="vt-btn" aria-label="縮小" title="縮小" onClick={() => zoom(1 / ZOOM_STEP)}>
          <MinusIcon />
        </button>
        <button type="button" className="vt-btn" aria-label="顯示全部物件" title="顯示全部物件" onClick={fitAll}>
          <FitIcon />
        </button>
      </div>
    </div>
  );
}
