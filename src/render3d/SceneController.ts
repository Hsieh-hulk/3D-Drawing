import type { Overlay } from '../model/measureOverlay';
import { fitPlan, NO_INSETS, type Insets } from './fit';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { formatNumber } from '../model/expr';
import { coordsValue, findPoint, LABEL_OFFSET_LIMIT, type Scene } from '../model/scene';
import type { Vec3, ViewPreset, ViewSettings } from '../model/types';
import { WORLD_UP, presetCameraPosition } from '../model/viewPresets';
import { axisStep } from '../projection/axisScale';
import { AXIS_COLORS, projectAutoAxes, projectPoint, projectToDrawing, sceneOccluders, type AxisWindow } from '../projection/project';
import type { Bounds, Drawing, Prim, Pt2, ViewCamera } from '../projection/types';
import type { OccluderSet } from '../projection/visibility';
import { CanvasPainter } from '../render2d/canvasRenderer';
import { DEFAULT_STYLE, paintDrawing, pointLabelBoxes, toPx, uiFontFamily, type PxTransform } from '../render2d/paint';
import { axisDragDelta, choosePlaneAxis, hitTest, screenToDrawing, snapValue, solveOnPlane } from './interaction';

const CAMERA_DISTANCE = 30;
const TRANSITION_MS = 480;

/** Camera position expressed as polar angle from +z and azimuth around z (z-up world). */
interface OrbitAngles {
  polar: number;
  azimuth: number;
}

function toAngles(v: THREE.Vector3): OrbitAngles {
  return { polar: Math.acos(Math.min(1, Math.max(-1, v.z / v.length()))), azimuth: Math.atan2(v.y, v.x) };
}

const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const EXPORT_PX_PER_UNIT = 60;
const HANDLE_LEN_PX = 48;
const TAP_SLOP_PX = 6;
const DRAG_START_PX = 3;
/** Touch grab radius around the already-selected point (larger than the 22 px used to pick a point). */
const SELECTED_TOUCH_RADIUS_PX = 34;
/** Zoom range of the interactive view (wide, Desmos-style: the axes rescale themselves). */
const MIN_ZOOM = 0.02;
const MAX_ZOOM = 500;
/** Exports keep the zoom range they always had, so a far zoom never yields a tiny or huge file. */
const EXPORT_MIN_ZOOM = 0.3;
const EXPORT_MAX_ZOOM = 6;
const AXIS_KEYS = ['x', 'y', 'z'] as const;
const preventDefault = (e: Event) => e.preventDefault();

export interface InteractionCallbacks {
  onSelect(id: string | null): void;
  /** Called once when a drag actually starts moving (one undo entry per drag). */
  onDragStart(): void;
  onDragMove(id: string, pos: Vec3): void;
  /** A started drag was aborted (Escape / Ctrl+Z mid-drag): put the point back. */
  onDragCancel(): void;
  /** A point's label is being dragged to a new offset (px, y up). `onDragStart` marks the undo step. */
  onLabelMove(id: string, offset: Pt2): void;
  /** Tap on empty space in place mode. */
  onPlace(pos: Vec3): void;
  /** Line tool: released a drag from one point onto another. */
  onConnect(fromId: string, toId: string): void;
  /** Face tool: tapped a point. */
  onFaceVertex(id: string): void;
  /** The user rotated the view (drag or arrow keys); not called for pan, zoom or preset moves. */
  onUserRotate(): void;
}

export type DrawTool = 'line' | 'face' | 'measure' | null;

interface LinkState {
  pointerId: number;
  fromId: string;
  cur: Pt2;
  overId: string | null;
}

interface LabelDragState {
  pointerId: number;
  id: string;
  startPx: Pt2;
  startOffset: Pt2;
  moved: boolean;
}

interface DragState {
  pointerId: number;
  id: string;
  /** 'axis' = along one coordinate axis (handle); 'plane' = within a coordinate plane (point body). */
  mode: 'axis' | 'plane';
  axis: 0 | 1 | 2;
  startPos: Vec3;
  startPx: Pt2;
  startPlanePos: Vec3 | null;
  lastPos: Vec3;
  moved: boolean;
}

/**
 * Interactive view. Three.js supplies only the orthographic camera and OrbitControls (rotate / pinch / pan);
 * all drawing goes through projectToDrawing → Canvas 2D, the same primitives the exporters use.
 * Pointer events that start on a point or a handle are intercepted (capture phase) for dragging;
 * everything else falls through to OrbitControls.
 */
export class SceneController {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly camera: THREE.OrthographicCamera;
  private readonly controls: OrbitControls;
  private readonly resizeObserver: ResizeObserver;
  private frameId = 0;
  private transition: { from: OrbitAngles; to: OrbitAngles; start: number } | null = null;
  /** Camera orientation when the current user gesture began; null once reported or after a preset move. */
  private gestureQuat: THREE.Quaternion | null = null;
  private dirty = true;
  private width = 0;
  private height = 0;

  private scene: Scene = { objects: [] };
  private selectedId: string | null = null;
  private view: ViewSettings | null = null;
  private placeMode = false;
  private drawTool: DrawTool = null;
  private labelDrag: LabelDragState | null = null;
  /** Heights of the point(s) under the mouse, shown as a small tag. */
  private hoverTip: { at: Pt2; text: string } | null = null;
  private measureOverlay: Overlay[] = [];
  private previewOverlay: Overlay[] = [];
  /** Object being pointed out (see `flash`); the pulse is skipped when the system asks for less motion. */
  private flashing: { id: string; start: number; still: boolean } | null = null;
  private faceDraft: string[] = [];
  private link: LinkState | null = null;

  /**
   * Cached projection of the content (everything but axes and grid); rebuilt only when the camera
   * orientation, the content, or the zoom bucket that sizes infinite lines changes.
   */
  private content: { key: string; drawing: Drawing; occluders: OccluderSet } | null = null;
  /** Auto axes + grid; they depend on the visible window, so they are rebuilt on pan/zoom (cheap). */
  private axes: { key: string; prims: Prim[] } | null = null;
  /** Content + axes, what is painted and hit-tested. */
  private drawing: Drawing | null = null;
  private contentVersion = 0;

  private readonly activePointers = new Set<number>();
  private drag: DragState | null = null;
  private tap: { pointerId: number; x: number; y: number; multi: boolean } | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: InteractionCallbacks,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'viewport-canvas';
    // Fail before touching the DOM or adding listeners, so the caller can show a message instead.
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    container.appendChild(this.canvas);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.camera.up.set(...WORLD_UP);
    this.camera.position.set(...presetCameraPosition('textbook', CAMERA_DISTANCE));
    this.camera.lookAt(0, 0, 0);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minZoom = MIN_ZOOM;
    this.controls.maxZoom = MAX_ZOOM;
    this.controls.zoomToCursor = true;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.addEventListener('start', () => {
      this.transition = null;
      this.gestureQuat = this.camera.quaternion.clone();
    });
    this.controls.addEventListener('change', () => {
      this.dirty = true;
      // Pan and zoom leave the orientation untouched, so only a real rotation passes this check.
      if (this.gestureQuat && this.camera.quaternion.angleTo(this.gestureQuat) > 1e-3) {
        this.gestureQuat = null;
        this.callbacks.onUserRotate();
      }
    });

    // Capture phase on the container runs before OrbitControls' listeners on the canvas.
    container.addEventListener('pointerdown', this.onPointerDown, { capture: true });
    container.addEventListener('pointermove', this.onPointerMove, { capture: true });
    container.addEventListener('pointerup', this.onPointerUp, { capture: true });
    container.addEventListener('pointercancel', this.onPointerCancel, { capture: true });
    container.addEventListener('pointerleave', this.onPointerLeave);
    // iPad / phones: a long press must never start text selection or open the callout menu.
    container.addEventListener('selectstart', preventDefault);
    container.addEventListener('contextmenu', preventDefault);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.loop();
  }

  syncScene(scene: Scene, selectedId: string | null): void {
    this.scene = scene;
    this.selectedId = selectedId;
    this.contentVersion++;
    this.dirty = true;
  }

  applySettings(view: ViewSettings): void {
    this.view = view;
    this.contentVersion++;
    this.dirty = true;
  }

  setRotateSpeed(speed: number): void {
    this.controls.rotateSpeed = speed;
  }

  /**
   * Aborts a point drag (or a line-tool connection) still in progress, e.g. on Escape / Ctrl+Z before the
   * pointer is released. Returns false when nothing was being dragged.
   */
  cancelDrag(): boolean {
    const d = this.drag;
    const l = this.link;
    const ld = this.labelDrag;
    if (!d && !l && !ld) return false;
    const id = d?.pointerId ?? l?.pointerId ?? ld!.pointerId;
    if (this.container.hasPointerCapture(id)) this.container.releasePointerCapture(id);
    this.drag = null;
    this.link = null;
    this.labelDrag = null;
    this.dirty = true;
    if (d?.moved || ld?.moved) this.callbacks.onDragCancel();
    return true;
  }

  /** Keyboard rotation (arrow keys on the focused drawing), in radians around the vertical axis and upward. */
  rotateBy(dAzimuth: number, dPolar: number): void {
    this.transition = null;
    const target = this.controls.target;
    const offset = this.camera.position.clone().sub(target);
    // Spherical coordinates assume +y up; the world uses +z up.
    const toYUp = new THREE.Quaternion().setFromUnitVectors(this.camera.up, new THREE.Vector3(0, 1, 0));
    offset.applyQuaternion(toYUp);
    const s = new THREE.Spherical().setFromVector3(offset);
    s.theta += dAzimuth;
    s.phi = Math.min(Math.PI - 0.01, Math.max(0.01, s.phi - dPolar));
    offset.setFromSpherical(s).applyQuaternion(toYUp.invert());
    this.camera.position.copy(target).add(offset);
    this.camera.lookAt(target);
    this.controls.update();
    this.dirty = true;
    this.callbacks.onUserRotate();
  }

  /**
   * Pans and zooms (keeping the viewing direction) so every given point is on screen with a margin,
   * e.g. to find an object placed far outside the current view.
   */
  fitTo(points: Vec3[], insets: Insets = NO_INSETS, pad = { x: 0, y: 0 }): void {
    if (points.length === 0 || this.width === 0 || this.height === 0) return;
    this.transition = null;
    const cam = this.getViewCamera();
    const pts = points.map((p) => projectPoint(p, cam));
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    // Zoom: the box plus margin fills the part of the screen the floating bars leave free.
    const { scaleNeeded, offsetPx } = fitPlan(box, this.width, this.height, insets, pad);
    const zoom = (this.camera.zoom * scaleNeeded) / this.pxPerUnit();
    this.camera.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    this.camera.updateProjectionMatrix();
    // Pan (after zooming, so px convert at the final scale): move target and camera together so the box
    // centre lands in the middle of the free area.
    const cx = (box.minX + box.maxX) / 2;
    const cy = (box.minY + box.maxY) / 2;
    const ppu = this.pxPerUnit();
    const now = this.transform(cam).origin;
    const shift = new THREE.Vector3(...cam.right)
      .multiplyScalar(cx - offsetPx[0] / ppu - now[0])
      .add(new THREE.Vector3(...cam.up).multiplyScalar(cy + offsetPx[1] / ppu - now[1]));
    this.controls.target.add(shift);
    this.camera.position.add(shift);
    this.controls.update();
    this.dirty = true;
  }

  /** Proportional zoom about the screen centre (used by the on-screen +/- buttons). */
  zoomBy(factor: number): void {
    this.camera.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.camera.zoom * factor));
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  setPlaceMode(on: boolean): void {
    this.placeMode = on;
    this.container.classList.toggle('is-placing', on);
    this.dirty = true;
  }

  /** Geometry of the current measurement (perpendicular, angle arc, normal arrow, picked objects). */
  setMeasureOverlay(items: Overlay[]): void {
    this.measureOverlay = items;
    this.dirty = true;
  }

  /** What the quick-input text would add, drawn faintly (cleared when the text no longer parses). */
  setPreviewOverlay(items: Overlay[]): void {
    this.previewOverlay = items;
    this.dirty = true;
  }

  /** Highlights one object on screen until called again with null. Never part of an export. */
  flash(id: string | null): void {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.flashing = id ? { id, start: performance.now(), still } : null;
    this.dirty = true;
  }

  setDrawTool(tool: DrawTool, faceDraft: string[]): void {
    this.drawTool = tool;
    this.faceDraft = faceDraft;
    if (!tool) this.link = null;
    this.container.classList.toggle('is-drawing', tool !== null);
    this.dirty = true;
  }

  /** Smoothly moves the camera to a preset orientation and resets zoom/pan. */
  goToPreset(preset: ViewPreset, animate = true): void {
    // Flush leftover damping momentum from a previous drag. Near the top-view pole even a tiny
    // residual azimuth delta visibly rotates the whole view, so it must be zeroed before moving.
    this.gestureQuat = null; // programmatic move: must not be mistaken for a user rotation
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
    this.controls.target.set(0, 0, 0);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    const to = new THREE.Vector3(...presetCameraPosition(preset, CAMERA_DISTANCE));
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!animate || reduceMotion) {
      this.camera.position.copy(to);
      this.controls.update();
      this.dirty = true;
      return;
    }
    this.transition = { from: toAngles(this.camera.position), to: toAngles(to), start: performance.now() };
  }

  /** Camera basis (right / up / forward) of the current view, used by the projection and exporters. */
  getViewCamera(): ViewCamera {
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    const right: Vec3 = [e[0], e[1], e[2]];
    const up: Vec3 = [e[4], e[5], e[6]];
    const forward: Vec3 = [-e[8], -e[9], -e[10]];
    return { right, up, forward };
  }

  /**
   * Camera orientation plus a device-independent scale (base × the user's zoom), so the same figure
   * exports at the same size from a phone, an iPad or a desktop window.
   */
  getExportContext(): { cam: ViewCamera; pxPerUnit: number } {
    const zoom = Math.min(EXPORT_MAX_ZOOM, Math.max(EXPORT_MIN_ZOOM, this.camera.zoom));
    return { cam: this.getViewCamera(), pxPerUnit: EXPORT_PX_PER_UNIT * zoom };
  }

  /**
   * Development aid: rotates the camera `frames` steps around the z-axis and times each full frame
   * (re-projection with hidden-line classification + canvas paint), then restores the view.
   */
  measureRotation(frames = 120): { objects: number; frames: number; avgMs: number; p95Ms: number; maxMs: number } {
    const saved = this.camera.position.clone();
    const times: number[] = [];
    const step = (2 * Math.PI) / frames;
    for (let i = 0; i < frames; i++) {
      this.camera.position.applyAxisAngle(new THREE.Vector3(0, 0, 1), step);
      this.camera.lookAt(this.controls.target);
      const t0 = performance.now();
      this.render();
      times.push(performance.now() - t0);
    }
    this.camera.position.copy(saved);
    this.camera.lookAt(this.controls.target);
    this.dirty = true;
    times.sort((a, b) => a - b);
    const round = (v: number) => Math.round(v * 100) / 100;
    return {
      objects: this.scene.objects.length,
      frames,
      avgMs: round(times.reduce((s, v) => s + v, 0) / frames),
      p95Ms: round(times[Math.floor(frames * 0.95)]),
      maxMs: round(times[frames - 1]),
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.container.removeEventListener('pointerdown', this.onPointerDown, { capture: true });
    this.container.removeEventListener('pointermove', this.onPointerMove, { capture: true });
    this.container.removeEventListener('pointerup', this.onPointerUp, { capture: true });
    this.container.removeEventListener('pointercancel', this.onPointerCancel, { capture: true });
    this.container.removeEventListener('pointerleave', this.onPointerLeave);
    this.container.removeEventListener('selectstart', preventDefault);
    this.container.removeEventListener('contextmenu', preventDefault);
    this.container.classList.remove('is-placing', 'is-hovering', 'is-drawing');
    this.canvas.remove();
  }

  // ---------------------------------------------------------------- geometry helpers

  private pxPerUnit(): number {
    const h = this.height || 600;
    return (this.camera.zoom * h) / (this.camera.top - this.camera.bottom);
  }

  private transform(cam: ViewCamera = this.getViewCamera()): PxTransform {
    const pos = this.camera.position;
    return {
      scale: this.pxPerUnit(),
      origin: projectPoint([pos.x, pos.y, pos.z], cam),
      cx: this.width / 2,
      cy: this.height / 2,
    };
  }

  /** Drawing-space rectangle currently on screen. */
  private visibleRect(t: PxTransform = this.transform()): Bounds {
    const hw = (this.width || 1) / 2 / t.scale;
    const hh = (this.height || 1) / 2 / t.scale;
    return { minX: t.origin[0] - hw, maxX: t.origin[0] + hw, minY: t.origin[1] - hh, maxY: t.origin[1] + hh };
  }

  /** World-space radius around the origin that covers the whole screen (at least axisRange). */
  private viewRadius(t: PxTransform = this.transform()): number {
    const r = this.visibleRect(t);
    const corner = Math.max(Math.hypot(r.minX, r.minY), Math.hypot(r.maxX, r.minY), Math.hypot(r.minX, r.maxY), Math.hypot(r.maxX, r.maxY));
    return Math.max(this.view?.axisRange ?? 5, corner);
  }

  /** Points may be dragged / placed this far from the origin (twice what is on screen). */
  private coordLimit(): number {
    return this.viewRadius() * 2;
  }

  private local(e: PointerEvent): Pt2 {
    const r = this.container.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  /** The selected point, when it can be dragged (visible and not the fixed origin O). */
  private draggableSelected(): { id: string; pos: Vec3 } | null {
    if (!this.selectedId) return null;
    const p = findPoint(this.scene, this.selectedId);
    if (!p || !p.visible || p.name === 'O') return null;
    return { id: p.id, pos: coordsValue(p.coords) };
  }

  /** Screen geometry of the three axis handles of the selected point. */
  private handles(): { axis: 0 | 1 | 2; base: Pt2; knob: Pt2; pxPerUnit: Pt2 }[] {
    if (this.drawTool) return []; // drawing tools never move points
    const sel = this.draggableSelected();
    if (!sel) return [];
    const cam = this.getViewCamera();
    const t = this.transform(cam);
    const base = toPx(t, projectPoint(sel.pos, cam));
    const out: { axis: 0 | 1 | 2; base: Pt2; knob: Pt2; pxPerUnit: Pt2 }[] = [];
    for (const axis of [0, 1, 2] as const) {
      const unit: Vec3 = [0, 0, 0].map((_, i) => sel.pos[i] + (i === axis ? 1 : 0)) as unknown as Vec3;
      const tip = toPx(t, projectPoint(unit, cam));
      const v: Pt2 = [tip[0] - base[0], tip[1] - base[1]];
      const len = Math.hypot(v[0], v[1]);
      if (len < 8) continue; // axis points almost straight at the viewer: not draggable from here
      out.push({ axis, base, knob: [base[0] + (v[0] / len) * HANDLE_LEN_PX, base[1] + (v[1] / len) * HANDLE_LEN_PX], pxPerUnit: v });
    }
    return out;
  }

  /** Screen position of a visible point, or null. */
  private pointPx(id: string, t: PxTransform, cam: ViewCamera): Pt2 | null {
    const p = findPoint(this.scene, id);
    if (!p) return null;
    return toPx(t, projectPoint(coordsValue(p.coords), cam));
  }

  private pointAt(x: number, y: number, touch: boolean): string | null {
    if (!this.drawing) return null;
    const hit = hitTest(this.drawing, this.transform(), x, y, touch ? 22 : 12);
    return hit?.kind === 'point' ? hit.id : null;
  }

  /** Snap step: the chosen grid step, refined to the current tick step when zoomed in (0 = off). */
  private snap(): number {
    const s = this.view?.snap ?? 1;
    if (s === 0) return 0;
    return Math.min(s, axisStep(this.getViewCamera(), this.pxPerUnit()));
  }

  // ---------------------------------------------------------------- pointer handling

  private onPointerDown = (e: PointerEvent): void => {
    if (e.target !== this.canvas) return; // overlay buttons inside the viewport handle their own clicks
    this.activePointers.add(e.pointerId);
    if (this.activePointers.size > 1) {
      if (this.tap) this.tap.multi = true;
      return; // second finger: let OrbitControls pinch/pan (an active point drag simply continues)
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const [x, y] = this.local(e);
    const touch = e.pointerType !== 'mouse';

    // Drawing tools: a point starts a connection (line) or is added to the face outline; anything else rotates.
    if (this.drawTool) {
      const id = this.pointAt(x, y, touch);
      if (id && this.drawTool === 'line') {
        e.stopPropagation();
        e.preventDefault();
        try {
          this.container.setPointerCapture(e.pointerId);
        } catch {
          /* see startDrag */
        }
        this.link = { pointerId: e.pointerId, fromId: id, cur: [x, y], overId: null };
        this.dirty = true;
        return;
      }
      if (id && this.drawTool === 'face') {
        e.stopPropagation();
        e.preventDefault();
        this.callbacks.onFaceVertex(id);
        return;
      }
      this.tap = { pointerId: e.pointerId, x, y, multi: false };
      return;
    }

    // 1. Axis handle of the selected point.
    const handle = this.handles().find((h) => Math.hypot(h.knob[0] - x, h.knob[1] - y) <= (touch ? 24 : 14));
    if (handle) {
      const sel = this.draggableSelected()!;
      this.startDrag(e, { id: sel.id, mode: 'axis', axis: handle.axis, startPos: sel.pos, startPx: [x, y], startPlanePos: null });
      return;
    }

    // 2. A point: select it and drag it within a coordinate plane. On touch, the selected point gets a larger
    // grab radius so a finger that lands a little off drags it instead of rotating the view.
    if (this.drawing) {
      const sel = touch ? this.draggableSelected() : null;
      const selPx = sel ? toPx(this.transform(), projectPoint(sel.pos, this.getViewCamera())) : null;
      const grabSelected = sel && selPx && Math.hypot(selPx[0] - x, selPx[1] - y) <= SELECTED_TOUCH_RADIUS_PX;
      const hit = grabSelected ? { kind: 'point' as const, id: sel.id } : hitTest(this.drawing, this.transform(), x, y, touch ? 22 : 12);
      if (hit?.kind === 'point') {
        const p = findPoint(this.scene, hit.id);
        this.callbacks.onSelect(hit.id);
        if (p && p.name !== 'O') {
          const pos = coordsValue(p.coords);
          const cam = this.getViewCamera();
          const axis = choosePlaneAxis(cam);
          const startPlanePos = solveOnPlane(screenToDrawing(this.transform(cam), x, y), cam, axis, pos[axis]);
          this.startDrag(e, { id: p.id, mode: 'plane', axis, startPos: pos, startPx: [x, y], startPlanePos });
        } else {
          e.stopPropagation(); // tapping O selects it without rotating the view
        }
        return;
      }
      const label = this.labelAt(x, y);
      if (label) {
        e.stopPropagation();
        e.preventDefault();
        try {
          this.container.setPointerCapture(e.pointerId);
        } catch {
          /* see startDrag */
        }
        this.labelDrag = { pointerId: e.pointerId, id: label.objectId, startPx: [x, y], startOffset: label.offsetPx, moved: false };
        this.dirty = true;
        return;
      }
    }

    // 3. Anything else: OrbitControls rotates; remember the position to detect a tap on release.
    this.tap = { pointerId: e.pointerId, x, y, multi: false };
  };

  private startDrag(e: PointerEvent, d: Omit<DragState, 'pointerId' | 'lastPos' | 'moved'>): void {
    e.stopPropagation();
    e.preventDefault();
    try {
      this.container.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone (e.g. released during the same frame): the drag still works without capture */
    }
    this.drag = { ...d, pointerId: e.pointerId, lastPos: d.startPos, moved: false };
    this.dirty = true;
  }

  private onPointerMove = (e: PointerEvent): void => {
    const l = this.link;
    if (l && e.pointerId === l.pointerId) {
      e.stopPropagation();
      const [x, y] = this.local(e);
      const over = this.pointAt(x, y, e.pointerType !== 'mouse');
      l.cur = [x, y];
      l.overId = over && over !== l.fromId ? over : null;
      this.dirty = true;
      return;
    }
    const ld = this.labelDrag;
    if (ld && e.pointerId === ld.pointerId) {
      e.stopPropagation();
      const [x, y] = this.local(e);
      if (!ld.moved) {
        if (Math.hypot(x - ld.startPx[0], y - ld.startPx[1]) < DRAG_START_PX) return;
        ld.moved = true;
        this.callbacks.onDragStart();
      }
      const clamp = (n: number) => Math.max(-LABEL_OFFSET_LIMIT, Math.min(LABEL_OFFSET_LIMIT, Math.round(n)));
      this.callbacks.onLabelMove(ld.id, [clamp(ld.startOffset[0] + x - ld.startPx[0]), clamp(ld.startOffset[1] - (y - ld.startPx[1]))]);
      return;
    }
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) {
      if (e.pointerType === 'mouse' && e.buttons === 0) this.updateHover(e);
      return;
    }
    e.stopPropagation();
    const [x, y] = this.local(e);
    if (!d.moved) {
      if (Math.hypot(x - d.startPx[0], y - d.startPx[1]) < DRAG_START_PX) return;
      d.moved = true;
      this.callbacks.onDragStart();
    }
    const step = this.snap();
    const next = [...d.startPos] as [number, number, number];
    if (d.mode === 'axis') {
      const h = this.handles().find((q) => q.axis === d.axis);
      if (!h) return;
      next[d.axis] = snapValue(d.startPos[d.axis] + axisDragDelta([x - d.startPx[0], y - d.startPx[1]], h.pxPerUnit), step);
    } else {
      if (!d.startPlanePos) return;
      const cam = this.getViewCamera();
      const cur = solveOnPlane(screenToDrawing(this.transform(cam), x, y), cam, d.axis, d.startPos[d.axis]);
      if (!cur) return;
      for (let i = 0; i < 3; i++) {
        if (i !== d.axis) next[i] = snapValue(d.startPos[i] + cur[i] - d.startPlanePos[i], step);
      }
    }
    // Keep points inside a sane range so a wild drag cannot fling them out of view.
    const limit = this.coordLimit();
    for (let i = 0; i < 3; i++) next[i] = Math.max(-limit, Math.min(limit, next[i]));
    if (next.every((v, i) => v === d.lastPos[i])) return;
    d.lastPos = next;
    this.callbacks.onDragMove(d.id, next);
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    const l = this.link;
    if (l && e.pointerId === l.pointerId) {
      e.stopPropagation();
      if (this.container.hasPointerCapture(e.pointerId)) this.container.releasePointerCapture(e.pointerId);
      this.link = null;
      this.dirty = true;
      const [x, y] = this.local(e);
      const target = this.pointAt(x, y, e.pointerType !== 'mouse');
      if (target && target !== l.fromId) this.callbacks.onConnect(l.fromId, target);
      return;
    }
    const ld = this.labelDrag;
    if (ld && e.pointerId === ld.pointerId) {
      e.stopPropagation();
      if (this.container.hasPointerCapture(e.pointerId)) this.container.releasePointerCapture(e.pointerId);
      this.labelDrag = null;
      this.dirty = true;
      if (!ld.moved) this.callbacks.onSelect(ld.id); // a tap on the label selects its point
      return;
    }
    const d = this.drag;
    if (d && e.pointerId === d.pointerId) {
      e.stopPropagation();
      if (this.container.hasPointerCapture(e.pointerId)) this.container.releasePointerCapture(e.pointerId);
      this.drag = null;
      this.dirty = true;
      return;
    }
    const t = this.tap;
    if (t && e.pointerId === t.pointerId) {
      this.tap = null;
      const [x, y] = this.local(e);
      if (!t.multi && Math.hypot(x - t.x, y - t.y) < TAP_SLOP_PX) this.handleTap(x, y, e.pointerType !== 'mouse');
    }
  };

  private onPointerLeave = (): void => this.setHoverTip(null);

  private onPointerCancel = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.drag?.pointerId === e.pointerId) this.drag = null;
    if (this.link?.pointerId === e.pointerId) this.link = null;
    if (this.labelDrag?.pointerId === e.pointerId) this.labelDrag = null;
    if (this.tap?.pointerId === e.pointerId) this.tap = null;
    this.dirty = true;
  };

  private handleTap(x: number, y: number, touch: boolean): void {
    if (this.drawTool === 'measure') {
      const hit = this.drawing ? hitTest(this.drawing, this.transform(), x, y, touch ? 22 : 12) : null;
      this.callbacks.onSelect(hit ? hit.id : null);
      return;
    }
    if (this.drawTool) return; // taps on empty space do nothing while drawing
    const hit = this.drawing ? hitTest(this.drawing, this.transform(), x, y, touch ? 22 : 12) : null;
    if (hit) {
      this.callbacks.onSelect(hit.id);
      return;
    }
    if (this.placeMode) {
      const cam = this.getViewCamera();
      const axis = choosePlaneAxis(cam);
      const pos = solveOnPlane(screenToDrawing(this.transform(cam), x, y), cam, axis, 0);
      const limit = this.coordLimit();
      if (pos && pos.every((v) => Math.abs(v) <= limit)) {
        this.callbacks.onPlace(pos.map((v) => snapValue(v, this.snap())) as unknown as Vec3);
        return;
      }
    }
    this.callbacks.onSelect(null);
  }

  private updateHover(e: PointerEvent): void {
    const [x, y] = this.local(e);
    const overHandle = this.handles().some((h) => Math.hypot(h.knob[0] - x, h.knob[1] - y) <= 14);
    const hit = !overHandle && this.drawing ? hitTest(this.drawing, this.transform(), x, y, 12) : null;
    const overLabel = !overHandle && hit?.kind !== 'point' && !this.drawTool && !!this.labelAt(x, y);
    this.container.classList.toggle('is-hovering', overHandle || hit?.kind === 'point' || overLabel);
    this.setHoverTip(hit?.kind === 'point' && !this.drawTool ? hit.id : null);
  }

  /** The hand-draggable point label under (x, y), if any (the last one drawn wins). */
  private labelAt(x: number, y: number): { objectId: string; offsetPx: Pt2 } | null {
    if (!this.drawing || this.drawTool) return null;
    const t = this.transform();
    const boxes = pointLabelBoxes((s, f) => new CanvasPainter(this.ctx).measure(s, f), this.drawing, (q) => toPx(t, q), DEFAULT_STYLE.fontScale);
    const pad = 3;
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i].box;
      if (x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad) return boxes[i];
    }
    return null;
  }

  /** Height tag for the hovered point and every point hidden right behind it (same screen spot, e.g. top view). */
  private setHoverTip(id: string | null): void {
    let next: { at: Pt2; text: string } | null = null;
    const p = id ? findPoint(this.scene, id) : null;
    if (p && this.drawing) {
      const t = this.transform();
      const cam = this.getViewCamera();
      const here = toPx(t, projectPoint(coordsValue(p.coords), cam));
      const same: { name: string; z: number }[] = [];
      for (const pr of this.drawing.prims) {
        if (pr.type !== 'point' || !pr.objectId) continue;
        const q = findPoint(this.scene, pr.objectId);
        if (!q) continue;
        const qp = toPx(t, projectPoint(coordsValue(q.coords), cam));
        if (Math.hypot(qp[0] - here[0], qp[1] - here[1]) <= 1.5) same.push({ name: q.name, z: coordsValue(q.coords)[2] });
      }
      same.sort((a, b) => b.z - a.z);
      next = { at: here, text: same.map((q) => `${q.name}  z = ${formatNumber(q.z)}`).join('　') };
    }
    const cur = this.hoverTip;
    if (next?.text === cur?.text && next?.at[0] === cur?.at[0] && next?.at[1] === cur?.at[1]) return;
    this.hoverTip = next;
    this.dirty = true;
  }

  // ---------------------------------------------------------------- rendering

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (w === 0 || h === 0) return;
    this.width = w;
    this.height = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    // Frustum fits the axis range in the shorter dimension; OrbitControls only needs the aspect to be right.
    const half = Math.max(this.view?.axisRange ?? 5, 3) * 1.25;
    const aspect = w / h;
    if (aspect >= 1) {
      this.camera.left = -half * aspect;
      this.camera.right = half * aspect;
      this.camera.top = half;
      this.camera.bottom = -half;
    } else {
      this.camera.left = -half;
      this.camera.right = half;
      this.camera.top = half / aspect;
      this.camera.bottom = -half / aspect;
    }
    this.camera.updateProjectionMatrix();
    // Resizing the canvas clears it. ResizeObserver runs after layout but before paint, so redraw right
    // here; waiting for the next animation frame would show one blank frame per resize, which flickers
    // continuously while the bottom sheet is being dragged. The cached projection is reused (only the
    // pixel transform changed), so this is cheap.
    this.render();
    this.dirty = false;
  }

  private render(): void {
    if (!this.view || this.width === 0) return;
    const cam = this.getViewCamera();
    const t = this.transform(cam);
    // Infinite lines are clipped to a cube sized by a power-of-two bucket of the visible radius, so the
    // content is re-projected only when zooming crosses a doubling, not on every frame.
    const lineExtent = Math.pow(2, Math.ceil(Math.log2(this.viewRadius(t) * 1.6)));
    const camKey = `${cam.forward.map((v) => v.toFixed(6)).join(',')}|${cam.up.map((v) => v.toFixed(6)).join(',')}`;
    const contentKey = `${this.contentVersion}|${camKey}|${lineExtent}`;
    let rebuilt = false;
    if (!this.content || this.content.key !== contentKey) {
      const occluders = sceneOccluders(this.scene, cam);
      const drawing = projectToDrawing(this.scene, cam, { view: this.view, selectedId: this.selectedId, axes: 'none', lineExtent, occluders });
      this.content = { key: contentKey, drawing, occluders };
      rebuilt = true;
    }
    const win: AxisWindow = { rect: this.visibleRect(t), pxPerUnit: t.scale };
    const axesKey = `${contentKey}|${win.pxPerUnit}|${win.rect.minX},${win.rect.minY},${win.rect.maxX},${win.rect.maxY}`;
    if (!this.axes || this.axes.key !== axesKey) {
      this.axes = { key: axesKey, prims: projectAutoAxes(cam, this.view, this.content.occluders, win) };
      rebuilt = true;
    }
    if (rebuilt || !this.drawing) {
      this.drawing = { prims: [...this.axes.prims, ...this.content.drawing.prims], bounds: this.content.drawing.bounds };
    }

    const dpr = this.canvas.width / this.width;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.width, this.height);
    const painter = new CanvasPainter(ctx);
    paintDrawing(painter, this.drawing, t, { ...DEFAULT_STYLE, showHiddenLines: this.view.showHiddenLines });
    this.paintOverlay(ctx);
  }

  /** Screen-only UI on top of the drawing (never exported): axis handles and the live coordinate readout. */
  private paintOverlay(ctx: CanvasRenderingContext2D): void {
    this.paintToolOverlay(ctx);
    this.paintOverlayItems(ctx, this.measureOverlay, '#e8590c', false);
    this.paintOverlayItems(ctx, this.previewOverlay, '#4c6ef5', true);
    this.paintFlash(ctx);
    this.paintHoverTip(ctx);
    const handles = this.handles();
    for (const h of handles) {
      const color = AXIS_COLORS[AXIS_KEYS[h.axis]];
      const active = this.drag?.mode === 'axis' && this.drag.axis === h.axis;
      ctx.globalAlpha = this.drag && !active ? 0.35 : 1;
      ctx.beginPath();
      ctx.moveTo(h.base[0], h.base[1]);
      ctx.lineTo(h.knob[0], h.knob[1]);
      ctx.setLineDash([]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(h.knob[0], h.knob[1], active ? 9 : 7.5, 0, Math.PI * 2);
      ctx.fillStyle = active ? color : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.font = 'italic 600 13px "Times New Roman", serif';
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ux = (h.knob[0] - h.base[0]) / HANDLE_LEN_PX;
      const uy = (h.knob[1] - h.base[1]) / HANDLE_LEN_PX;
      ctx.fillText(AXIS_KEYS[h.axis], h.knob[0] + ux * 15, h.knob[1] + uy * 15);
      ctx.globalAlpha = 1;
    }

    // Coordinate readout while dragging.
    if (this.drag?.moved) {
      const p = findPoint(this.scene, this.drag.id);
      const base = handles[0]?.base;
      if (p && base) {
        const text = `${p.name}(${p.coords.map((c) => formatNumber(c.value)).join(', ')})`;
        ctx.font = `600 13px ${uiFontFamily()}`;
        const w = ctx.measureText(text).width + 16;
        const x = Math.min(Math.max(base[0] - w / 2, 4), this.width - w - 4);
        const y = Math.max(base[1] - 44, 4);
        ctx.fillStyle = 'rgba(29, 35, 43, 0.88)';
        ctx.beginPath();
        ctx.roundRect(x, y, w, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + 8, y + 12.5);
      }
    }
  }

  private paintHoverTip(ctx: CanvasRenderingContext2D): void {
    const tip = this.hoverTip;
    if (!tip || this.drag || this.labelDrag) return;
    ctx.font = `600 13px ${uiFontFamily()}`;
    const w = ctx.measureText(tip.text).width + 16;
    const x = Math.min(Math.max(tip.at[0] - w / 2, 4), this.width - w - 4);
    const y = tip.at[1] - 40 < 4 ? tip.at[1] + 16 : tip.at[1] - 40;
    ctx.fillStyle = 'rgba(29, 35, 43, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tip.text, x + 8, y + 12.5);
  }

  /** A pulsing halo over the flashed object's lines and points (its faces' outline when it has no lines). */
  private paintFlash(ctx: CanvasRenderingContext2D): void {
    const f = this.flashing;
    if (!f || !this.drawing) return;
    const prims = this.drawing.prims.filter((p) => 'objectId' in p && p.objectId === f.id);
    if (prims.length === 0) return;
    const t = this.transform(this.getViewCamera());
    // Three pulses over the two seconds the highlight lasts.
    const wave = f.still ? 1 : 0.5 - 0.5 * Math.cos(((performance.now() - f.start) / 650) * Math.PI * 2);
    const hasLines = prims.some((p) => p.type === 'line');
    ctx.save();
    ctx.strokeStyle = '#e8590c';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.3 + 0.4 * wave;
    ctx.lineWidth = 7 + 5 * wave;
    // One path for all lines: stroking short pieces one by one would darken every joint of a curve.
    ctx.beginPath();
    for (const p of prims) {
      if (p.type === 'line') {
        const a = toPx(t, p.a);
        const b = toPx(t, p.b);
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
      } else if (p.type === 'polygon' && !hasLines) {
        p.pts.forEach((q, i) => {
          const at = toPx(t, q);
          if (i === 0) ctx.moveTo(at[0], at[1]);
          else ctx.lineTo(at[0], at[1]);
        });
        ctx.closePath();
      }
    }
    ctx.stroke();
    ctx.lineWidth = 4;
    for (const p of prims) {
      if (p.type !== 'point') continue;
      const at = toPx(t, p.p);
      ctx.beginPath();
      ctx.arc(at[0], at[1], 11 + 7 * wave, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Screen-only drawing of the measurement geometry (see `Overlay`). */
  private paintOverlayItems(ctx: CanvasRenderingContext2D, items: Overlay[], color: string, faint: boolean): void {
    if (items.length === 0) return;
    const cam = this.getViewCamera();
    const t = this.transform(cam);
    const px = (p: Vec3): Pt2 => toPx(t, projectPoint(p, cam));
    ctx.save();
    if (faint) ctx.globalAlpha = 0.75;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;
    for (const o of items) {
      if (o.kind === 'segment') {
        const a = px(o.a);
        const b = px(o.b);
        ctx.setLineDash(o.arrow ? [] : [6, 4]);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        if (o.arrow) {
          const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(b[0], b[1]);
          ctx.lineTo(b[0] - 11 * Math.cos(ang - 0.4), b[1] - 11 * Math.sin(ang - 0.4));
          ctx.lineTo(b[0] - 11 * Math.cos(ang + 0.4), b[1] - 11 * Math.sin(ang + 0.4));
          ctx.closePath();
          ctx.fill();
        }
      } else if (o.kind === 'polyline') {
        ctx.setLineDash(faint ? [6, 4] : []);
        ctx.beginPath();
        o.pts.forEach((p, i) => {
          const q = px(p);
          if (i === 0) ctx.moveTo(q[0], q[1]);
          else ctx.lineTo(q[0], q[1]);
        });
        ctx.stroke();
      } else {
        const q = px(o.p);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(q[0], q[1], faint ? 4 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(q[0], q[1], 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Live preview of the drawing tools: the line being dragged and the face being outlined. */
  private paintToolOverlay(ctx: CanvasRenderingContext2D): void {
    if (!this.drawTool) return;
    const cam = this.getViewCamera();
    const t = this.transform(cam);
    const ring = (p: Pt2, color: string) => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 9, 0, Math.PI * 2);
      ctx.setLineDash([]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    const accent = '#2f6fd6';

    if (this.drawTool === 'line' && this.link) {
      const from = this.pointPx(this.link.fromId, t, cam);
      const to = this.link.overId ? this.pointPx(this.link.overId, t, cam) : this.link.cur;
      if (from && to) {
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        ctx.lineTo(to[0], to[1]);
        ctx.setLineDash(this.link.overId ? [] : [6, 5]);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = accent;
        ctx.stroke();
        ring(from, accent);
        if (this.link.overId) ring(to, accent);
      }
    }

    if (this.drawTool === 'face' && this.faceDraft.length > 0) {
      const pts = this.faceDraft.map((id) => this.pointPx(id, t, cam)).filter((p): p is Pt2 => !!p);
      if (pts.length >= 3) {
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        ctx.globalAlpha = 0.15;
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
      ctx.setLineDash([]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = accent;
      ctx.stroke();
      if (pts.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
        ctx.lineTo(pts[0][0], pts[0][1]);
        ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      pts.forEach((p, i) => {
        ring(p, accent);
        ctx.font = `600 11px ${uiFontFamily()}`;
        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), p[0] + 13, p[1] - 13);
      });
    }
  }

  private loop = (): void => {
    this.frameId = requestAnimationFrame(this.loop);
    if (this.transition) {
      const tt = Math.min((performance.now() - this.transition.start) / TRANSITION_MS, 1);
      const eased = easeInOutCubic(tt);
      const { from, to } = this.transition;
      // Interpolate polar and azimuth separately (shortest way around) so the view tilts and turns
      // together; a straight lerp of positions keeps the old azimuth until the very last frames
      // near the top-view pole, then snaps the whole drawing around.
      let dAz = to.azimuth - from.azimuth;
      dAz -= Math.round(dAz / (2 * Math.PI)) * 2 * Math.PI;
      const polar = from.polar + (to.polar - from.polar) * eased;
      const az = from.azimuth + dAz * eased;
      const s = Math.sin(polar);
      this.camera.position.set(
        CAMERA_DISTANCE * s * Math.cos(az),
        CAMERA_DISTANCE * s * Math.sin(az),
        CAMERA_DISTANCE * Math.cos(polar),
      );
      if (tt >= 1) this.transition = null;
      this.dirty = true;
    }
    if (this.controls.update()) this.dirty = true;
    if (this.flashing && !this.flashing.still) this.dirty = true;
    if (this.dirty) {
      this.dirty = false;
      this.render();
    }
  };
}
