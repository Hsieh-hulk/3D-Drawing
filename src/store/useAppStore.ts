import { create } from 'zustand';
import { DEFAULT_EXPORT_OPTIONS, type ExportOptions } from '../export/frame';
import { addPlane, addSegment, runCommand } from '../model/commands';
import { evaluate, formatNumber, normalizeInput, parseEquation, toExactText } from '../model/expr';
import { isMeasurable } from '../model/measure';
import { parseProject } from '../model/project';
import {
  EMPTY_SCENE,
  POINT_COLOR,
  POINT_NAME_RE,
  findPoint,
  isSolidVertex,
  newId,
  nextPointName,
  pointByName,
  removeObject,
  ungroupSolid,
  type Coords,
  type Scene,
  type SceneObject,
  type SolidTemplate,
} from '../model/scene';
import { createSolid } from '../model/solids';
import type { Vec3, ViewPreset, ViewSettings } from '../model/types';
import { clampRotateSpeed, loadAutosave, loadAutosaveChecked, loadRotateSpeed, startAutosave, type StorageStatus } from './persistence';

/** Drawing tools in the 3D view: drag point→point to connect, or tap points to outline a face. */
export type DrawTool = 'line' | 'face' | 'measure' | null;

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string; existingId?: string };

const HISTORY_LIMIT = 100;
/** How long an object stays highlighted after `flashObject`. */
export const FLASH_MS = 2000;

export const DEFAULT_VIEW: ViewSettings = {
  preset: 'textbook',
  showGrid: true,
  showAxes: true,
  showTickLabels: true,
  showPointCoords: false,
  showHiddenLines: true,
  snap: 1,
  axisRange: 5,
};

interface AppState {
  view: ViewSettings;
  /** Increments on every preset click so the viewport re-applies a preset even when it is unchanged. */
  viewRequestId: number;
  scene: Scene;
  selectedId: string | null;
  /** Tap on empty space in the 3D view adds a point. */
  placeMode: boolean;
  drawTool: DrawTool;
  /** Point ids picked so far while outlining a face. */
  faceDraft: string[];
  /** Feedback of the last drawing-tool action, shown on the viewport. */
  toolMessage: { ok: boolean; text: string } | null;
  /** Objects picked in the measure tool (at most two, oldest first). */
  measureIds: string[];

  /** Undo stack (older scenes) and redo stack. Scenes are immutable, so snapshots are cheap. */
  past: Scene[];
  future: Scene[];
  undo: () => void;
  redo: () => void;

  setPreset: (preset: ViewPreset) => void;
  /** The user rotated the view by hand: highlight 'textbook' without moving the camera (no viewRequestId bump). */
  leavePreset: () => void;
  toggleGrid: () => void;
  toggleTickLabels: () => void;
  togglePointCoords: () => void;
  toggleHiddenLines: () => void;
  setSnap: (snap: ViewSettings['snap']) => void;
  /** Drag-to-rotate sensitivity of the 3D view (a user preference, not part of the project file). */
  rotateSpeed: number;
  setRotateSpeed: (speed: number) => void;
  togglePlaceMode: () => void;
  setDrawTool: (tool: DrawTool) => void;
  /** Line tool: connects two existing points with a segment. */
  connectPoints: (aId: string, bId: string) => ActionResult;
  /** Face tool: adds (or removes, if it was the last one picked) a vertex of the face being outlined. */
  toggleFaceVertex: (id: string) => void;
  finishFace: () => ActionResult;
  cancelFace: () => void;
  /** Sets (or clears with null) the fill colour of one face of a solid, or of every face with 'all'. */
  setSolidFaceColor: (id: string, face: number | 'all', color: string | null) => void;

  runCommand: (input: string) => ActionResult;
  updatePointCoord: (id: string, axis: 0 | 1 | 2, src: string) => ActionResult;
  renamePoint: (id: string, name: string) => ActionResult;
  updateObject: (id: string, patch: Partial<Pick<SceneObject, 'color' | 'visible'>>) => void;
  togglePointCoordsHidden: (id: string) => void;
  togglePointGuides: (id: string) => void;
  addSolid: (template: SolidTemplate, params: Record<string, number>) => ActionResult;
  setSegmentInfinite: (id: string, infinite: boolean) => void;
  /** Replaces an equation's text (validated first). */
  updateEquationSource: (id: string, src: string) => ActionResult;
  setEquationExtend: (id: string, extend3d: boolean) => void;
  /** Deletes an object; a solid's vertices are locked (refused) — use ungroupSolid first. */
  removeObject: (id: string) => void;
  /** Turns a solid into plain points, segments and planes (one undo step). */
  ungroupSolid: (id: string) => void;
  clearScene: () => void;
  select: (id: string | null) => void;
  /** Object being pointed out on the drawing and in the list; `nonce` restarts it when asked again. */
  flash: { id: string; nonce: number } | null;
  flashObject: (id: string) => void;
  /** A tap in the measure tool: picks `id` (a third pick starts over); null clears the picks. */
  pickMeasure: (id: string | null) => void;

  /** Adds a point at a 3D position (tap in place mode) and selects it. */
  addPointAt: (pos: Vec3) => void;
  /** Drag lifecycle: one undo entry per drag, live moves in between. */
  beginDrag: () => void;
  movePointLive: (id: string, pos: Vec3) => void;
  /** Moves a point's label while it is being dragged (no undo entry of its own; `beginDrag` made one). */
  setLabelOffsetLive: (id: string, offset: [number, number]) => void;
  /** Puts a point's label back at its automatic position. */
  resetPointLabel: (id: string) => void;
  /** Aborts the drag in progress: restores the scene saved by beginDrag (no redo entry). */
  cancelDrag: () => void;

  loadProjectText: (text: string) => ActionResult;

  exportOptions: ExportOptions;
  setExportOptions: (patch: Partial<ExportOptions>) => void;

  /** Whether autosave to this browser works (shown as a warning when it does not). */
  storageStatus: StorageStatus;
  /** Another tab saved newer work; this tab stops autosaving until the student chooses. */
  externalChange: boolean;
  /** One-off message about the autosave (e.g. it was corrupt and was backed up). */
  storageNotice: string | null;
  dismissStorageNotice: () => void;
  /** Loads the other tab's autosave (undoable). */
  reloadFromStorage: () => void;
  /** Keeps this tab's work and saves it over the other tab's. */
  keepThisTab: () => void;
}

/** Coordinate text written after a drag: exact form for snapped values, 2 decimals otherwise. */
function coordText(v: number, snap: number): string {
  return snap > 0 ? toExactText(v) : formatNumber(Math.round(v * 100) / 100);
}

/** Shallow field comparison: true when both objects hold the same keys with identical values. */
function sameFields(a: object, b: object): boolean {
  const ka = Object.keys(a) as (keyof typeof a)[];
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => Object.is(a[k], b[k]));
}

const boot = loadAutosaveChecked();
const saved = boot.saved;

export const useAppStore = create<AppState>((set, get) => {
  /** Applies a new scene and records the previous one for undo. */
  const commit = (scene: Scene, extra: Partial<AppState> = {}) => {
    const { scene: prev, past } = get();
    if (scene === prev) return;
    set({ scene, past: [...past, prev].slice(-HISTORY_LIMIT), future: [], toolMessage: null, ...extra });
  };
  /** Applies `fn` to every object; an edit that changes no field (same value picked again) adds no undo step. */
  const mapObjects = (fn: (o: SceneObject) => SceneObject) => {
    const prev = get().scene.objects;
    let changed = false;
    const objects = prev.map((o) => {
      const next = fn(o);
      if (next === o || sameFields(next, o)) return o;
      changed = true;
      return next;
    });
    if (changed) commit({ objects });
  };
  /** Drops the selection when the selected object no longer exists. */
  const validSelection = (scene: Scene, id: string | null) => (id && scene.objects.some((o) => o.id === id) ? id : null);
  let flashTimer: ReturnType<typeof setTimeout> | undefined;
  let flashCount = 0;
  /** A refused duplicate points at the object that is already there. */
  const pointOut = <R extends { ok: boolean; existingId?: string }>(r: R): R => {
    if (!r.ok && r.existingId) get().flashObject(r.existingId);
    return r;
  };

  return {
    view: { ...DEFAULT_VIEW, ...saved?.view },
    viewRequestId: 0,
    rotateSpeed: loadRotateSpeed(),
    scene: saved?.scene ?? EMPTY_SCENE,
    selectedId: null,
    flash: null,
    placeMode: false,
    drawTool: null,
    faceDraft: [],
    toolMessage: null,
    measureIds: [],
    past: [],
    future: [],

    undo: () => {
      const { past, future, scene, selectedId } = get();
      if (past.length === 0) return;
      const prev = past[past.length - 1];
      set({ scene: prev, past: past.slice(0, -1), future: [scene, ...future], selectedId: validSelection(prev, selectedId), toolMessage: null });
    },
    redo: () => {
      const { past, future, scene, selectedId } = get();
      if (future.length === 0) return;
      const next = future[0];
      set({ scene: next, past: [...past, scene], future: future.slice(1), selectedId: validSelection(next, selectedId), toolMessage: null });
    },

    setPreset: (preset) => set((s) => ({ view: { ...s.view, preset }, viewRequestId: s.viewRequestId + 1 })),
    leavePreset: () => set((s) => (s.view.preset === 'textbook' ? s : { view: { ...s.view, preset: 'textbook' } })),
    toggleGrid: () => set((s) => ({ view: { ...s.view, showGrid: !s.view.showGrid } })),
    toggleTickLabels: () => set((s) => ({ view: { ...s.view, showTickLabels: !s.view.showTickLabels } })),
    togglePointCoords: () => set((s) => ({ view: { ...s.view, showPointCoords: !s.view.showPointCoords } })),
    toggleHiddenLines: () => set((s) => ({ view: { ...s.view, showHiddenLines: !s.view.showHiddenLines } })),
    setSnap: (snap) => set((s) => ({ view: { ...s.view, snap } })),
    setRotateSpeed: (speed) => set({ rotateSpeed: clampRotateSpeed(speed) }),
    togglePlaceMode: () => set((s) => ({ placeMode: !s.placeMode, drawTool: null, faceDraft: [], toolMessage: null, measureIds: [] })),

    setDrawTool: (tool) =>
      set((s) => ({
        drawTool: s.drawTool === tool ? null : tool,
        placeMode: false,
        faceDraft: [],
        toolMessage: null,
        measureIds: [],
        selectedId: null,
      })),

    pickMeasure: (id) =>
      set(({ scene, measureIds }) => {
        if (id === null) return { measureIds: [] };
        const o = scene.objects.find((x) => x.id === id);
        if (!o || !isMeasurable(o) || measureIds.includes(id)) return {};
        return { measureIds: measureIds.length >= 2 ? [id] : [...measureIds, id] };
      }),

    connectPoints: (aId, bId) => {
      const scene = get().scene;
      const a = findPoint(scene, aId);
      const b = findPoint(scene, bId);
      const r: ActionResult = !a || !b ? { ok: false, error: '找不到這個點' } : (() => {
        const c = addSegment(scene, a.name, b.name, false);
        if (!c.ok) return pointOut(c);
        commit(c.scene);
        return { ok: true, message: c.message };
      })();
      set({ toolMessage: r.ok ? { ok: true, text: r.message ?? '' } : { ok: false, text: r.error } });
      return r;
    },

    toggleFaceVertex: (id) => {
      const { faceDraft, scene } = get();
      if (!findPoint(scene, id)) return;
      const i = faceDraft.indexOf(id);
      if (i === faceDraft.length - 1 && i >= 0) {
        set({ faceDraft: faceDraft.slice(0, -1), toolMessage: null });
        return;
      }
      if (i === 0 && faceDraft.length >= 3) {
        get().finishFace();
        return;
      }
      if (i >= 0) return;
      set({ faceDraft: [...faceDraft, id], toolMessage: null });
    },

    finishFace: () => {
      const { faceDraft, scene } = get();
      const names = faceDraft.map((id) => findPoint(scene, id)?.name).filter((n): n is string => !!n);
      const c = names.length < 3 ? ({ ok: false, error: '至少要點選 3 個點才能建立平面' } as const) : addPlane(scene, names);
      if (!c.ok) {
        set({ toolMessage: { ok: false, text: c.error } });
        return pointOut(c);
      }
      commit(c.scene, { faceDraft: [], toolMessage: { ok: true, text: c.message } });
      return { ok: true, message: c.message };
    },

    cancelFace: () => set({ faceDraft: [], toolMessage: null }),

    setSolidFaceColor: (id, face, color) =>
      mapObjects((o) => {
        if (o.id !== id || o.kind !== 'solid') return o;
        const faceColors = o.faces.map((_, i) => (face === 'all' || i === face ? color : (o.faceColors?.[i] ?? null)));
        return faceColors.some((c) => c) ? { ...o, faceColors } : { ...o, faceColors: undefined };
      }),

    runCommand: (input) => {
      const r = runCommand(input, get().scene);
      if (!r.ok) return pointOut(r);
      commit(r.scene);
      return { ok: true, message: r.message };
    },

    updatePointCoord: (id, axis, src) => {
      const target = findPoint(get().scene, id);
      if (target?.name === 'O') return { ok: false, error: '原點 O 固定在 (0, 0, 0)' };
      const r = evaluate(src);
      if (!r.ok) return r;
      mapObjects((o) => {
        if (o.id !== id || o.kind !== 'point') return o;
        const coords = [...o.coords] as Coords;
        coords[axis] = { src: src.trim(), value: r.value };
        return { ...o, coords };
      });
      return { ok: true };
    },

    renamePoint: (id, rawName) => {
      const name = rawName.trim();
      if (!POINT_NAME_RE.test(name)) return { ok: false, error: "點的名稱需以大寫英文字母開頭，例如 A、B1、A'" };
      if (name === 'O') return { ok: false, error: 'O 保留給原點' };
      const clash = pointByName(get().scene, name);
      if (clash && clash.id !== id) return { ok: false, error: `已經有點 ${name}` };
      mapObjects((o) => (o.id === id && o.kind === 'point' ? { ...o, name } : o));
      return { ok: true };
    },

    updateObject: (id, patch) => mapObjects((o) => (o.id === id ? { ...o, ...patch } : o)),

    togglePointCoordsHidden: (id) =>
      mapObjects((o) => (o.id === id && o.kind === 'point' ? { ...o, hideCoords: o.hideCoords ? undefined : true } : o)),
    togglePointGuides: (id) => mapObjects((o) => (o.id === id && o.kind === 'point' ? { ...o, guides: !o.guides } : o)),

    addSolid: (template, params) => {
      const r = createSolid(get().scene, template, params);
      if (!r.ok) return pointOut(r);
      commit(r.scene);
      return { ok: true, message: r.message };
    },

    setSegmentInfinite: (id, infinite) =>
      mapObjects((o) => (o.id === id && o.kind === 'segment' ? { ...o, infinite } : o)),

    updateEquationSource: (id, src) => {
      const text = normalizeInput(src).trim();
      const r = parseEquation(text);
      if (!r.ok) return r;
      mapObjects((o) => (o.id === id && o.kind === 'equation' ? { ...o, source: text } : o));
      return { ok: true };
    },

    setEquationExtend: (id, extend3d) =>
      mapObjects((o) => (o.id === id && o.kind === 'equation' ? { ...o, extend3d } : o)),

    removeObject: (id) => {
      const { scene } = get();
      if (isSolidVertex(scene, id)) return;
      const next = removeObject(scene, id);
      commit(next, { selectedId: validSelection(next, get().selectedId) });
    },

    ungroupSolid: (id) => {
      const next = ungroupSolid(get().scene, id);
      commit(next, { selectedId: validSelection(next, get().selectedId) });
    },

    clearScene: () => {
      if (get().scene.objects.length === 0) return;
      commit(EMPTY_SCENE, { selectedId: null });
    },

    select: (id) => set({ selectedId: id }),

    flashObject: (id) => {
      clearTimeout(flashTimer);
      set({ flash: { id, nonce: ++flashCount } });
      flashTimer = setTimeout(() => set({ flash: null }), FLASH_MS);
    },

    addPointAt: (pos) => {
      const { scene, view } = get();
      const id = newId('p');
      const coords = pos.map((v) => ({ src: coordText(v, view.snap), value: v })) as Coords;
      commit(
        { objects: [...scene.objects, { id, kind: 'point', name: nextPointName(scene), color: POINT_COLOR, visible: true, coords }] },
        { selectedId: id },
      );
    },

    beginDrag: () => {
      const { scene, past } = get();
      set({ past: [...past, scene].slice(-HISTORY_LIMIT), future: [] });
    },

    cancelDrag: () => {
      const { past } = get();
      if (past.length === 0) return;
      set({ scene: past[past.length - 1], past: past.slice(0, -1) });
    },

    setLabelOffsetLive: (id, offset) =>
      set((s) => ({
        scene: { objects: s.scene.objects.map((o) => (o.id === id && o.kind === 'point' ? { ...o, labelOffset: offset } : o)) },
      })),

    resetPointLabel: (id) =>
      mapObjects((o) => {
        if (o.id !== id || o.kind !== 'point' || !o.labelOffset) return o;
        const { labelOffset: _drop, ...rest } = o;
        return rest;
      }),

    movePointLive: (id, pos) => {
      const snap = get().view.snap;
      set((s) => ({
        scene: {
          objects: s.scene.objects.map((o) =>
            o.id === id && o.kind === 'point'
              ? { ...o, coords: pos.map((v) => ({ src: coordText(v, snap), value: v })) as Coords }
              : o,
          ),
        },
      }));
    },

    loadProjectText: (text) => {
      const r = parseProject(text);
      if (!r.ok) return r;
      commit(r.scene, { selectedId: null, view: { ...get().view, ...r.view } });
      const n = r.scene.objects.length;
      return { ok: true, message: r.dropped > 0 ? `已開啟 ${n} 個物件（略過 ${r.dropped} 個無效物件）` : `已開啟 ${n} 個物件` };
    },

    exportOptions: { ...DEFAULT_EXPORT_OPTIONS, ...saved?.exportOptions },
    setExportOptions: (patch) => set((s) => ({ exportOptions: { ...s.exportOptions, ...patch } })),

    storageStatus: 'ok',
    storageNotice: boot.notice,
    dismissStorageNotice: () => set({ storageNotice: null }),
    externalChange: false,
    reloadFromStorage: () => {
      const latest = loadAutosave();
      if (latest) {
        commit(latest.scene, {
          selectedId: null,
          view: { ...get().view, ...latest.view },
          exportOptions: { ...get().exportOptions, ...latest.exportOptions },
        });
      }
      set({ externalChange: false });
      // Just loaded what is stored: writing it back would only bump savedAt and make the other tab ask again.
      // Nothing readable stored: save this tab's state so the autosave exists again.
      autosave.resume({ save: !latest });
    },
    keepThisTab: () => {
      set({ externalChange: false });
      autosave.resume();
    },
  };
});

const autosave = startAutosave(useAppStore, {
  onStatus: (storageStatus) => useAppStore.setState({ storageStatus }),
  onExternalChange: () => useAppStore.setState({ externalChange: true }),
});
