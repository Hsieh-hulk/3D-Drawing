import { sampleEquation } from './equationSampler';
import { evaluate, normalizeInput, parseEquation, splitTopLevel } from './expr';
import { planeNormal } from './geometry';
import { dot, length, scale, sub } from './vec3';
import {
  PLANE_PALETTE,
  POINT_COLOR,
  SEGMENT_COLOR,
  coordsValue,
  equations,
  newId,
  planes,
  nextPointName,
  nextVectorColor,
  pointByName,
  segments,
  vectorByName,
  vectors,
  type Coords,
  type PointObj,
  type Scene,
} from './scene';

/**
 * Quick-input commands understood by the text box:
 *   A(1, 2, 3)  /  A = (1, 2, 3)  /  (1, 2, 3)   → add or update a point (auto-named when no name)
 *   u = (1, -1, 2)                                → add or update a component vector from O
 *   AB  /  向量 AB  /  vec AB                      → vector from point A to point B
 *   線段 AB  /  seg AB                             → segment AB
 *   直線 AB  /  line AB                            → infinite line through A and B
 *   平面 ABC  /  平面 ABCD                         → translucent plane polygon through ≥3 coplanar points
 *   y = x^2  /  x = 3  /  x = sin(y)              → 2D equation (curve on the xy-plane, can extend to 3D)
 */
/** `existingId`: the command was refused because this object is already in the scene. */
export type CommandResult = { ok: true; scene: Scene; message: string } | { ok: false; error: string; existingId?: string };

function alreadyExists(what: string, existingId: string): CommandResult {
  return { ok: false, error: `${what} 已存在`, existingId };
}

const squash = (text: string) => text.replace(/\s+/g, '');
/** Same text, not merely the same value: retyping 1/2 as 0.5 is an edit of how the coordinate reads. */
const sameCoordText = (a: Coords, b: Coords) => a.every((c, i) => squash(c.src) === squash(b[i].src));

const NAME = "[A-Z][0-9']*";
const POINT_RE = new RegExp(`^(${NAME})?\\s*=?\\s*\\((.*)\\)$`);
const COMP_VECTOR_RE = /^([a-z][0-9]*)\s*=\s*\((.*)\)$/;
// Keywords are matched case-sensitively on purpose: point names must stay upper-case.
const SEGMENT_RE = new RegExp(`^(線段|直線|segment|seg|line)\\s*(${NAME})\\s*(${NAME})$`);
const VECTOR_RE = new RegExp(`^(?:向量|vector|vec)?\\s*(${NAME})\\s*(${NAME})$`);
const PLANE_RE = new RegExp(`^(平面|plane)\\s*((?:${NAME}\\s*){3,})$`);
const NAME_G = new RegExp(NAME, 'g');
/** Looks like a 2D equation: one side is exactly x or y (case-insensitive, as students type X too). */
const EQUATION_RE = /^[xy]\s*=|=\s*[xy]$/i;

const AXIS_NAMES = ['x', 'y', 'z'];

export function parseCoords(body: string): { ok: true; coords: Coords } | { ok: false; error: string } {
  const parts = body.trim() === '' ? [] : splitTopLevel(body);
  if (parts.length !== 3) return { ok: false, error: `需要 3 個座標 (x, y, z)，目前有 ${parts.length} 個` };
  const coords: { src: string; value: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const r = evaluate(parts[i]);
    if (!r.ok) return { ok: false, error: `${AXIS_NAMES[i]} 座標：${r.error}` };
    coords.push({ src: parts[i], value: r.value });
  }
  return { ok: true, coords: coords as Coords };
}

/** Coordinates use degrees but equations use radians, so feedback names the unit whenever trig is involved. */
const TRIG_RE = /(sin|cos|tan)\s*\(/i;
function trigNote(text: string, unit: '度' | '弧度'): string {
  return TRIG_RE.test(text) ? `（三角函數以「${unit}」計）` : '';
}

function missingPoint(name: string): string {
  return `找不到點 ${name}，請先輸入 ${name}(x, y, z)`;
}

export function runCommand(input: string, scene: Scene): CommandResult {
  // Normalize full-width characters, but keep case for point names (vector names are lower-case).
  const text = normalizeInput(input)
    .trim()
    // Tolerate common extras: a trailing ; or , and a 點 / 向量 prefix copied from the problem text.
    .replace(/[;,]+$/, '')
    .replace(/^(?:點|point)\s*(?=[A-Z(])/, '')
    .replace(/^(?:向量|vector|vec)\s*(?=[a-z][0-9]*\s*=)/, '')
    .trim();
  if (!text) return { ok: false, error: '請輸入內容，例如 A(1, 2, 3)' };

  const looksLikeEquation = EQUATION_RE.test(text);

  let m = COMP_VECTOR_RE.exec(text);
  if (m) {
    const [, name, body] = m;
    const parsed = parseCoords(body);
    // "y = (x + 1)" is an equation, not a vector named y; a real vector always has 3 components.
    if (!parsed.ok && looksLikeEquation && splitTopLevel(body).length !== 3) return addEquation(scene, text);
    if (!parsed.ok) return parsed;
    const existing = vectorByName(scene, name);
    if (existing) {
      if (existing.def.type === 'components' && sameCoordText(existing.def.comps, parsed.coords)) {
        return alreadyExists(`向量 ${name}`, existing.id);
      }
      return {
        ok: true,
        message: `已更新向量 ${name}${trigNote(body, '度')}`,
        scene: {
          objects: scene.objects.map((o) =>
            o.id === existing.id && o.kind === 'vector'
              ? { ...o, def: { type: 'components', origin: o.def.type === 'components' ? o.def.origin : null, comps: parsed.coords } }
              : o,
          ),
        },
      };
    }
    return {
      ok: true,
      message: `已新增向量 ${name}${trigNote(body, '度')}`,
      scene: {
        objects: [
          ...scene.objects,
          {
            id: newId('v'),
            kind: 'vector',
            name,
            color: nextVectorColor(scene),
            visible: true,
            def: { type: 'components', origin: null, comps: parsed.coords },
          },
        ],
      },
    };
  }

  // A point may legitimately be named X or Y ("X = (1, 2, 3)"); valid coordinates win over the equation reading.
  const pointBody = POINT_RE.exec(text)?.[2];
  if (looksLikeEquation && !(pointBody !== undefined && parseCoords(pointBody).ok)) return addEquation(scene, text);

  m = POINT_RE.exec(text);
  if (m) {
    const name = m[1] ?? nextPointName(scene);
    const parsed = parseCoords(m[2]);
    if (name === 'O') {
      if (parsed.ok && parsed.coords.every((c) => c.value === 0)) {
        const origin = pointByName(scene, 'O');
        if (origin) return alreadyExists('原點 O', origin.id);
        return { ok: true, scene: withOrigin(scene, 'O'), message: '已加入原點 O' };
      }
      return { ok: false, error: 'O 保留給原點 (0, 0, 0)，請換一個名稱' };
    }
    if (!parsed.ok) return parsed;
    const existing = pointByName(scene, name);
    if (existing) {
      if (sameCoordText(existing.coords, parsed.coords)) return alreadyExists(`點 ${name}`, existing.id);
      return {
        ok: true,
        message: `已更新點 ${name}${trigNote(m[2], '度')}`,
        scene: {
          objects: scene.objects.map((o) =>
            o.id === existing.id ? { ...existing, coords: parsed.coords } : o,
          ),
        },
      };
    }
    return {
      ok: true,
      message: `已新增點 ${name}${trigNote(m[2], '度')}`,
      scene: {
        objects: [
          ...scene.objects,
          { id: newId('p'), kind: 'point', name, color: POINT_COLOR, visible: true, coords: parsed.coords },
        ],
      },
    };
  }

  m = PLANE_RE.exec(text);
  if (m) return addPlane(scene, m[2].match(NAME_G) ?? []);

  m = SEGMENT_RE.exec(text);
  if (m) {
    const [, kindWord, an, bn] = m;
    return addSegment(scene, an, bn, kindWord === '直線' || kindWord === 'line');
  }

  m = VECTOR_RE.exec(text);
  if (m) return addPointVector(scene, m[1], m[2]);

  // Anything else with "=" and a bare x or y is an attempted equation (e.g. x^2 + y^2 = 4): say what is supported.
  if (/=/.test(text) && /(^|[^a-z])[xy]([^a-z]|$)/i.test(text)) return addEquation(scene, text);

  return { ok: false, error: diagnose(text) };
}

const GENERIC_ERROR = '看不懂這個輸入。可以試試：A(1, 2, 3)、u = (1, -1, 2)、AB、線段 BC、y = x^2';

/** A specific hint for common student typos, falling back to the generic message with examples. */
function diagnose(text: string): string {
  if (/[[\]{}]/.test(text)) return '座標請用小括號 ( )，例如 A(1, 2, 3)';
  const open = (text.match(/\(/g) ?? []).length;
  const close = (text.match(/\)/g) ?? []).length;
  if (open > close) return '括號沒有成對：少了右括號「)」，例如 A(1, 2, 3)';
  if (close > open) return '括號沒有成對：少了左括號「(」，例如 A(1, 2, 3)';
  if (/^[a-z][a-z0-9']*\s*\(/.test(text)) {
    return '點的名稱要用大寫英文字母，例如 A(1, 2, 3)；小寫名稱加等號是向量，例如 a = (1, 2, 3)';
  }
  if (/^(線斷|線短|現段|綫段|線端)/.test(text)) return '是不是要輸入「線段」？例如 線段 AB';
  const seg = /^(線段|直線|segment|seg|line)\s*(.*)$/.exec(text);
  if (seg) return `${seg[1]}需要兩個點（大寫英文名稱），例如 ${seg[1]} AB`;
  if (/^(平面|plane)/.test(text)) return '平面至少需要 3 個點（大寫英文名稱），例如 平面 ABC';
  if (/^[a-z][0-9']*\s*[a-z][0-9']*$/.test(text)) return '點的名稱要用大寫：向量請輸入 AB（由 A 指向 B）';
  return GENERIC_ERROR;
}

export function addEquation(scene: Scene, source: string): CommandResult {
  const text = normalizeInput(source).trim();
  const eq = parseEquation(text);
  if (!eq.ok) return eq;
  const key = (s: string) => squash(s).toLowerCase();
  const same = equations(scene).find((e) => key(e.source) === key(text));
  if (same) return alreadyExists(`方程式 ${same.source}`, same.id);
  // Valid but nothing to see near the origin (y = 1000, y = sqrt(-1 - x^2)): say so instead of a blank screen.
  const empty = sampleEquation(eq, 10, 200, 20).length === 0 ? '（在目前範圍內沒有可畫出的點，請檢查式子或縮小畫面）' : '';
  return {
    ok: true,
    message: `已新增方程式 ${text}${trigNote(text, '弧度')}${empty}`,
    scene: {
      objects: [
        ...scene.objects,
        {
          id: newId('eq'),
          kind: 'equation',
          source: text,
          extend3d: false,
          color: PLANE_PALETTE[equations(scene).length % PLANE_PALETTE.length],
          visible: true,
        },
      ],
    },
  };
}

/** Problems constantly use the origin O (向量 OA, 線段 OB), so referencing O creates O(0, 0, 0) on demand. */
function withOrigin(scene: Scene, ...names: string[]): Scene {
  if (!names.includes('O') || pointByName(scene, 'O')) return scene;
  const zero = { src: '0', value: 0 };
  return {
    objects: [
      { id: newId('p'), kind: 'point', name: 'O', color: POINT_COLOR, visible: true, coords: [zero, zero, zero] },
      ...scene.objects,
    ],
  };
}

/** Two different points at the same place cannot define a direction (the line or vector would be invisible). */
function samePosition(a: PointObj, b: PointObj): boolean {
  return length(sub(coordsValue(a.coords), coordsValue(b.coords))) < 1e-9;
}

export function addPointVector(scene: Scene, fromName: string, toName: string): CommandResult {
  scene = withOrigin(scene, fromName, toName);
  const a = pointByName(scene, fromName);
  const b = pointByName(scene, toName);
  if (!a) return { ok: false, error: missingPoint(fromName) };
  if (!b) return { ok: false, error: missingPoint(toName) };
  if (a.id === b.id) return { ok: false, error: '向量的起點與終點不能相同' };
  if (samePosition(a, b)) return { ok: false, error: `${a.name}、${b.name} 兩點座標相同，無法建立向量` };
  const dup = vectors(scene).find((v) => v.def.type === 'points' && v.def.from === a.id && v.def.to === b.id);
  if (dup) return alreadyExists(`向量 ${a.name}${b.name}`, dup.id);
  return {
    ok: true,
    message: `已新增向量 ${a.name}${b.name}`,
    scene: {
      objects: [
        ...scene.objects,
        {
          id: newId('v'),
          kind: 'vector',
          name: '',
          color: nextVectorColor(scene),
          visible: true,
          def: { type: 'points', from: a.id, to: b.id },
        },
      ],
    },
  };
}

export function addPlane(scene: Scene, names: string[]): CommandResult {
  scene = withOrigin(scene, ...names);
  if (names.length < 3) return { ok: false, error: '平面至少需要 3 個點' };
  if (new Set(names).size !== names.length) return { ok: false, error: '平面的點不能重複' };
  const pts: PointObj[] = [];
  for (const n of names) {
    const p = pointByName(scene, n);
    if (!p) return { ok: false, error: missingPoint(n) };
    pts.push(p);
  }
  const pos = pts.map((p) => coordsValue(p.coords));
  // Normal from the first non-collinear triple; every other point must lie on that plane.
  const normal = planeNormal(pos);
  if (!normal) return { ok: false, error: '這些點在同一直線上，無法決定平面' };
  const unit = scale(normal, 1 / length(normal));
  if (pos.some((p) => Math.abs(dot(sub(p, pos[0]), unit)) > 1e-6)) {
    return { ok: false, error: '這些點不在同一個平面上' };
  }
  // The student's point order is kept for the name (平面 ABC stays ABC); drawing orders the vertices around
  // their centroid (orderPolygon), so "平面 ACBD" still gives a simple polygon.
  const label = pts.map((p) => p.name).join('');
  const dup = planes(scene).find(
    (pl) => pl.pointIds.length === pts.length && pts.every((p) => pl.pointIds.includes(p.id)),
  );
  if (dup) return alreadyExists(`平面 ${label}`, dup.id);
  return {
    ok: true,
    message: `已新增平面 ${label}`,
    scene: {
      objects: [
        ...scene.objects,
        {
          id: newId('pl'),
          kind: 'plane',
          pointIds: pts.map((p) => p.id),
          color: PLANE_PALETTE[planes(scene).length % PLANE_PALETTE.length],
          visible: true,
        },
      ],
    },
  };
}

export function addSegment(scene: Scene, aName: string, bName: string, infinite: boolean): CommandResult {
  scene = withOrigin(scene, aName, bName);
  const a = pointByName(scene, aName);
  const b = pointByName(scene, bName);
  const word = infinite ? '直線' : '線段';
  if (!a) return { ok: false, error: missingPoint(aName) };
  if (!b) return { ok: false, error: missingPoint(bName) };
  if (a.id === b.id) return { ok: false, error: `${word}需要兩個不同的點` };
  if (samePosition(a, b)) return { ok: false, error: `${a.name}、${b.name} 兩點座標相同，無法建立${word}` };
  const dup = segments(scene).find(
    (s) => s.infinite === infinite && ((s.a === a.id && s.b === b.id) || (s.a === b.id && s.b === a.id)),
  );
  if (dup) return alreadyExists(`${word} ${a.name}${b.name}`, dup.id);
  return {
    ok: true,
    message: `已新增${word} ${a.name}${b.name}`,
    scene: {
      objects: [
        ...scene.objects,
        { id: newId('s'), kind: 'segment', a: a.id, b: b.id, infinite, color: SEGMENT_COLOR, visible: true },
      ],
    },
  };
}
