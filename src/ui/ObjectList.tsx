import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { formatNumber } from '../model/expr';
import {
  FILL_PALETTE,
  equations,
  findPoint,
  groupBySolid,
  objectName,
  planeLabel,
  planes,
  points,
  segmentLabel,
  segments,
  solidTitle,
  vectorComponents,
  vectorLabel,
  vectors,
  type EquationObj,
  type PlaneObj,
  type PointObj,
  type SceneObject,
  type SegmentObj,
  type SolidGroup,
  type SolidObj,
  type VectorObj,
} from '../model/scene';
import { useAppStore, type ActionResult } from '../store/useAppStore';
import { canRemove, confirmRemove } from './confirmRemove';
import { MeasureCard } from './MeasureCard';
import { useSectionStore, type SectionKey } from './objectSections';
import { ExpandIcon, EyeIcon, EyeOffIcon, GuidesIcon, LockIcon, TrashIcon, UngroupIcon } from './icons';
import { usePanelStore } from './panelTab';

/** True for rows drawn under a solid (indented). */
const NestedContext = createContext(false);

/** Text field that commits on blur/Enter, keeps invalid drafts visible with an error, and reverts on Escape. */
function CommitField(props: {
  value: string;
  label: string;
  className?: string;
  onCommit: (v: string) => ActionResult;
  onError: (msg: string) => void;
  /** Put the last valid value back when a commit fails (names: never show two points with the same name). */
  revertOnError?: boolean;
}) {
  const { value, label, className, onCommit, onError, revertOnError } = props;
  const [draft, setDraft] = useState(value);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setDraft(value);
    setInvalid(false);
  }, [value]);

  const commit = () => {
    if (draft === value) return;
    const r = onCommit(draft);
    if (!r.ok && revertOnError) {
      setDraft(value);
      setInvalid(false);
      onError(`${r.error}（已還原為 ${value}）`);
      return;
    }
    setInvalid(!r.ok);
    onError(r.ok ? '' : r.error);
  };

  return (
    <input
      className={`field ${className ?? ''}`}
      value={draft}
      // Long expressions are cut off by the narrow field: the tooltip shows all of it.
      title={draft}
      aria-label={label}
      aria-invalid={invalid}
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(value);
          setInvalid(false);
          onError('');
        }
      }}
    />
  );
}

function RowActions({ obj }: { obj: SceneObject }) {
  const scene = useAppStore((s) => s.scene);
  const updateObject = useAppStore((s) => s.updateObject);
  const removeObject = useAppStore((s) => s.removeObject);
  const ungroupSolid = useAppStore((s) => s.ungroupSolid);
  const showCoords = useAppStore((s) => s.view.showPointCoords);
  const name = objectName(scene, obj);
  const locked = !canRemove(scene, obj);

  const remove = () => {
    if (confirmRemove(scene, obj)) removeObject(obj.id);
  };

  return (
    <div className="row-actions">
      {obj.kind === 'point' && <GuidesToggle p={obj} />}
      {obj.kind === 'point' && obj.labelOffset && <LabelResetButton p={obj} />}
      {obj.kind === 'point' && showCoords && <CoordsToggle p={obj} />}
      {obj.kind === 'solid' && (
        <button
          type="button"
          className="icon-btn"
          aria-label={`拆解 ${name}`}
          title="拆解：變成獨立的點、線段與平面，之後可個別刪除"
          onClick={(e) => {
            e.stopPropagation();
            ungroupSolid(obj.id);
          }}
        >
          <UngroupIcon />
        </button>
      )}
      <button
        type="button"
        className="icon-btn"
        aria-label={obj.visible ? `隱藏 ${name}` : `顯示 ${name}`}
        aria-pressed={!obj.visible}
        onClick={(e) => {
          e.stopPropagation();
          updateObject(obj.id, { visible: !obj.visible });
        }}
      >
        {obj.visible ? <EyeIcon /> : <EyeOffIcon />}
      </button>
      {locked ? (
        <span
          className="icon-btn icon-btn--locked"
          role="img"
          aria-label={`${name} 屬於幾何體，無法單獨刪除`}
          title="屬於幾何體：請刪除整個幾何體，或先按「拆解」"
        >
          <LockIcon />
        </span>
      ) : (
        <button
          type="button"
          className="icon-btn icon-btn--danger"
          aria-label={`刪除 ${name}`}
          onClick={(e) => {
            e.stopPropagation();
            remove();
          }}
        >
          <TrashIcon />
        </button>
      )}
    </div>
  );
}

function LabelResetButton({ p }: { p: PointObj }) {
  const resetPointLabel = useAppStore((s) => s.resetPointLabel);
  return (
    <button
      type="button"
      className="icon-btn icon-btn--text"
      aria-label={`重設點 ${p.name} 的標籤位置`}
      title="標籤已手動移動，點一下還原自動位置"
      onClick={(e) => {
        e.stopPropagation();
        resetPointLabel(p.id);
      }}
    >
      ↺
    </button>
  );
}

function CoordsToggle({ p }: { p: PointObj }) {
  const togglePointCoordsHidden = useAppStore((s) => s.togglePointCoordsHidden);
  return (
    <button
      type="button"
      className="icon-btn icon-btn--text"
      aria-label={`${p.hideCoords ? '顯示' : '隱藏'}點 ${p.name} 的座標標示`}
      aria-pressed={!!p.hideCoords}
      title={p.hideCoords ? '座標已隱藏，點一下顯示' : '隱藏這個點的座標標示'}
      onClick={(e) => {
        e.stopPropagation();
        togglePointCoordsHidden(p.id);
      }}
    >
      (,)
    </button>
  );
}

function GuidesToggle({ p }: { p: PointObj }) {
  const togglePointGuides = useAppStore((s) => s.togglePointGuides);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={`${p.guides ? '隱藏' : '顯示'}點 ${p.name} 的垂足輔助線`}
      aria-pressed={!!p.guides}
      title="垂足輔助線"
      onClick={(e) => {
        e.stopPropagation();
        togglePointGuides(p.id);
      }}
    >
      <GuidesIcon />
    </button>
  );
}

function Row({ obj, children }: { obj: SceneObject; children: ReactNode }) {
  const selectedId = useAppStore((s) => s.selectedId);
  const select = useAppStore((s) => s.select);
  const selected = selectedId === obj.id;
  const flash = useAppStore((s) => (s.flash?.id === obj.id ? s.flash.nonce : 0));
  const nested = useContext(NestedContext);
  const ref = useRef<HTMLLIElement>(null);
  const tab = usePanelStore((s) => s.tab);
  // Selecting in the 3D view reveals the matching row in the list (again when the object tab comes forward).
  useEffect(() => {
    if (selected && ref.current && !ref.current.contains(document.activeElement)) {
      ref.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selected, tab]);
  useEffect(() => {
    if (flash) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [flash, tab]);
  return (
    <li
      ref={ref}
      className={`obj-row${nested ? ' obj-row--nested' : ''}${selected ? ' is-selected' : ''}${obj.visible ? '' : ' is-hidden'}${flash ? ` is-flashing-${flash % 2}` : ''}`}
      // Keyboard users select a row with Tab + Enter/Space (then Delete removes it, like a click).
      tabIndex={0}
      onClick={(e) => {
        // Editing a field selects the row but never toggles it off.
        // The colour dot of rows with colour settings opens them the same way.
        const fromControl = (e.target as HTMLElement).closest('input, select, button, .swatch--editable, .measure-card');
        select(fromControl ? obj.id : selected ? null : obj.id);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        select(selected ? null : obj.id);
      }}
    >
      {children}
    </li>
  );
}

function PointRow({ p }: { p: PointObj }) {
  const selected = useAppStore((s) => s.selectedId === p.id);
  const updatePointCoord = useAppStore((s) => s.updatePointCoord);
  const renamePoint = useAppStore((s) => s.renamePoint);
  // Name and coordinate errors are kept apart so one never hides the other.
  const [nameError, setNameError] = useState('');
  const [coordErrors, setCoordErrors] = useState<Record<string, string>>({});
  const errors = [nameError, ...(['x', 'y', 'z'] as const).map((a) => coordErrors[a]).filter(Boolean)].filter(Boolean);
  return (
    <Row obj={p}>
      <div className="row-head">
        <span className="swatch" style={{ background: p.color }} aria-hidden="true" />
        <CommitField
          className="name-field"
          value={p.name}
          label={`點 ${p.name} 的名稱`}
          onCommit={(v) => renamePoint(p.id, v)}
          onError={setNameError}
          revertOnError
        />
        <RowActions obj={p} />
      </div>
      <div className="coord-row">
        {(['x', 'y', 'z'] as const).map((axis, i) => (
          <label key={axis} className={`coord coord--${axis}`}>
            <span className="coord-axis">{axis}</span>
            <CommitField
              className="coord-field"
              value={p.coords[i].src}
              label={`點 ${p.name} 的 ${axis} 座標`}
              onCommit={(v) => updatePointCoord(p.id, i as 0 | 1 | 2, v)}
              onError={(msg) => setCoordErrors((e) => ({ ...e, [axis]: msg ? `${axis} 座標：${msg}` : '' }))}
            />
          </label>
        ))}
      </div>
      {errors.map((msg) => (
        <p key={msg} className="feedback is-error" role="alert">
          {msg}
        </p>
      ))}
      {selected && <MeasureCard obj={p} />}
    </Row>
  );
}

/** Row of colour swatches plus a custom colour input; `allowNone` adds a "no fill" choice. */
function ColorPicker(props: { value: string | null; label: string; allowNone?: boolean; onChange: (c: string | null) => void }) {
  const { value, label, allowNone, onChange } = props;
  const current = value?.toLowerCase() ?? null;
  return (
    <div className="color-picker" role="group" aria-label={label}>
      {allowNone && (
        <button
          type="button"
          className="color-chip color-chip--none"
          aria-label="不填色"
          aria-pressed={current === null}
          title="不填色"
          onClick={() => onChange(null)}
        />
      )}
      {FILL_PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          className="color-chip"
          style={{ background: c }}
          aria-label={`顏色 ${c}`}
          aria-pressed={current === c}
          onClick={() => onChange(c)}
        />
      ))}
      <label className="color-chip color-chip--custom" title="自訂顏色">
        <span className="visually-hidden">自訂顏色</span>
        <input type="color" value={value ?? '#5b8def'} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

function PlaneRow({ pl }: { pl: PlaneObj }) {
  const scene = useAppStore((s) => s.scene);
  const selected = useAppStore((s) => s.selectedId === pl.id);
  const updateObject = useAppStore((s) => s.updateObject);
  const label = planeLabel(scene, pl);
  return (
    <Row obj={pl}>
      <div className="row-head">
        <span className="swatch swatch--square swatch--editable" style={{ background: pl.color, opacity: 0.6 }} title="點一下設定顏色" aria-hidden="true" />
        <span className="obj-label">平面 {label}</span>
        <RowActions obj={pl} />
      </div>
      {selected && <MeasureCard obj={pl} />}
      {selected && <ColorPicker value={pl.color} label={`平面 ${label} 的顏色`} onChange={(c) => c && updateObject(pl.id, { color: c })} />}
    </Row>
  );
}

function EquationRow({ eq }: { eq: EquationObj }) {
  const selected = useAppStore((s) => s.selectedId === eq.id);
  const updateObject = useAppStore((s) => s.updateObject);
  const updateEquationSource = useAppStore((s) => s.updateEquationSource);
  const setEquationExtend = useAppStore((s) => s.setEquationExtend);
  const [error, setError] = useState('');
  return (
    <Row obj={eq}>
      <div className="row-head">
        <span
          className={`swatch swatch--editable${eq.extend3d ? ' swatch--square' : ''}`}
          style={{ background: eq.color, opacity: eq.extend3d ? 0.6 : 1 }}
          title="點一下設定顏色"
          aria-hidden="true"
        />
        <CommitField
          className="eq-field"
          value={eq.source}
          label={`方程式 ${eq.source}`}
          onCommit={(v) => updateEquationSource(eq.id, v)}
          onError={setError}
          revertOnError
        />
        <RowActions obj={eq} />
      </div>
      <label className="ex-check eq-extend">
        <input type="checkbox" checked={eq.extend3d} onChange={(e) => setEquationExtend(eq.id, e.target.checked)} />
        延伸到 3D
      </label>
      {error && (
        <p className="feedback is-error" role="alert">
          {error}
        </p>
      )}
      {selected && <ColorPicker value={eq.color} label={`方程式 ${eq.source} 的顏色`} onChange={(c) => c && updateObject(eq.id, { color: c })} />}
    </Row>
  );
}

function SolidRow({ s }: { s: SolidObj }) {
  const scene = useAppStore((st) => st.scene);
  const selected = useAppStore((st) => st.selectedId === s.id);
  const setSolidFaceColor = useAppStore((st) => st.setSolidFaceColor);
  const colored = s.faceColors?.filter(Boolean).length ?? 0;
  const faceName = (f: number[]) => f.map((i) => findPoint(scene, s.vertexIds[i])?.name ?? '?').join('');
  const paintAll = (c: string | null) => setSolidFaceColor(s.id, 'all', c);
  return (
    <Row obj={s}>
      <div className="row-head">
        <span className="swatch swatch--square swatch--editable" style={{ background: s.color }} title="點一下設定面的顏色" aria-hidden="true" />
        <span className="obj-label">
          {solidTitle(scene, s)}
          {colored > 0 && <span className="obj-meta">　{colored} 面上色</span>}
        </span>
        <RowActions obj={s} />
      </div>
      {selected && (
        <div className="face-colors">
          <div className="face-color-row">
            <span className="face-name">全部面</span>
            <ColorPicker value={null} label="全部面的顏色" allowNone onChange={paintAll} />
          </div>
          {s.faces.map((f, i) => (
            <div key={i} className="face-color-row">
              <span className="face-name">面 {faceName(f)}</span>
              <ColorPicker
                value={s.faceColors?.[i] ?? null}
                label={`面 ${faceName(f)} 的顏色`}
                allowNone
                onChange={(c) => setSolidFaceColor(s.id, i, c)}
              />
            </div>
          ))}
        </div>
      )}
    </Row>
  );
}

function VectorRow({ v }: { v: VectorObj }) {
  const scene = useAppStore((s) => s.scene);
  const selected = useAppStore((s) => s.selectedId === v.id);
  const comps = vectorComponents(scene, v);
  return (
    <Row obj={v}>
      <div className="row-head">
        <span className="swatch" style={{ background: v.color }} aria-hidden="true" />
        <span className="obj-label">
          <span className="vec-name" style={{ color: v.color }}>
            {vectorLabel(scene, v)}
          </span>
          <span className="obj-meta">
            {comps ? `= (${comps.map(formatNumber).join(', ')})` : ''}
            {comps && comps.every((c) => Math.abs(c) < 1e-9) ? '　零向量' : ''}
          </span>
        </span>
        <RowActions obj={v} />
      </div>
      {selected && <MeasureCard obj={v} />}
    </Row>
  );
}

function SegmentRow({ s }: { s: SegmentObj }) {
  const scene = useAppStore((st) => st.scene);
  const selected = useAppStore((st) => st.selectedId === s.id);
  const setSegmentInfinite = useAppStore((st) => st.setSegmentInfinite);
  return (
    <Row obj={s}>
      <div className="row-head">
        <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
        <span className="obj-label">
          {s.infinite ? '直線' : '線段'} {segmentLabel(scene, s)}
        </span>
        <button
          type="button"
          className="btn btn-small"
          onClick={(e) => {
            e.stopPropagation();
            setSegmentInfinite(s.id, !s.infinite);
          }}
        >
          改為{s.infinite ? '線段' : '直線'}
        </button>
        <RowActions obj={s} />
      </div>
      {selected && <MeasureCard obj={s} />}
    </Row>
  );
}

function DerivedRow({ o }: { o: SceneObject }) {
  if (o.kind === 'plane') return <PlaneRow pl={o} />;
  if (o.kind === 'segment') return <SegmentRow s={o} />;
  if (o.kind === 'vector') return <VectorRow v={o} />;
  return null;
}

/** A solid with the objects built on it nested underneath; its vertices fold away by default. */
function SolidGroupRows({ group }: { group: SolidGroup }) {
  const { solid, vertices, derived } = group;
  const [open, setOpen] = useState(false);
  const selectedInside = useAppStore((s) => vertices.some((v) => v.id === s.selectedId));
  // Selecting a vertex in the 3D view opens the folded list so its row can be revealed.
  useEffect(() => {
    if (selectedInside) setOpen(true);
  }, [selectedInside]);
  return (
    <>
      <SolidRow s={solid} />
      <NestedContext.Provider value={true}>
        {derived.map((o) => (
          <DerivedRow key={o.id} o={o} />
        ))}
        {vertices.length > 0 && (
          <li className="obj-group-toggle">
            <button type="button" className="btn btn-small" aria-expanded={open} onClick={() => setOpen(!open)}>
              <ExpandIcon open={open} /> 頂點 <span className="count">{vertices.length}</span>
            </button>
          </li>
        )}
        {open && vertices.map((p) => <PointRow key={p.id} p={p} />)}
      </NestedContext.Provider>
    </>
  );
}

/** One kind of object under a title that folds it away. `ids` are all objects listed inside. */
function Section(props: { id: SectionKey; title: string; count: number; ids: string[]; children: ReactNode }) {
  const { id, title, count, ids, children } = props;
  const isOpen = useSectionStore((s) => !s.closed.includes(id));
  const toggle = useSectionStore((s) => s.toggle);
  const open = useSectionStore((s) => s.open);
  const picked = useAppStore((s) => (s.selectedId && ids.includes(s.selectedId) ? s.selectedId : null));
  const flash = useAppStore((s) => (s.flash && ids.includes(s.flash.id) ? s.flash.nonce : 0));
  const reveal = usePanelStore((s) => s.revealCount);
  // An object picked on the drawing, or pointed out as a duplicate, must not stay folded away.
  useEffect(() => {
    if (picked || flash) open(id);
  }, [picked, flash, reveal, open, id]);
  if (count === 0) return null;
  return (
    <section className="obj-section">
      <h3 className="obj-section-title">
        <button type="button" className="obj-section-toggle" aria-expanded={isOpen} onClick={() => toggle(id)}>
          <ExpandIcon open={isOpen} /> {title} <span className="count">{count}</span>
        </button>
      </h3>
      {isOpen && <ul className="obj-list">{children}</ul>}
    </section>
  );
}

export function ObjectList() {
  const scene = useAppStore((s) => s.scene);
  const { groups, grouped } = groupBySolid(scene);
  // Objects already drawn under a solid are not repeated in the per-kind sections.
  const free = <T extends SceneObject>(list: T[]) => list.filter((o) => !grouped.has(o.id));
  const pts = free(points(scene));
  const vecs = free(vectors(scene));
  const segs = free(segments(scene));
  const pls = free(planes(scene));
  const eqs = equations(scene);

  const ids = (list: SceneObject[]) => list.map((o) => o.id);
  const solidIds = groups.flatMap((g) => ids([g.solid, ...g.vertices, ...g.derived]));

  if (scene.objects.length === 0) {
    return (
      <div className="panel-empty">
        <p>尚未加入任何物件。</p>
        <p className="panel-empty-sub">在上方輸入 A(1, 2, 3) 後按「新增」，就會畫出點 A。</p>
      </div>
    );
  }

  return (
    <>
      <Section id="equations" title="方程式" count={eqs.length} ids={ids(eqs)}>
        {eqs.map((eq) => (
          <EquationRow key={eq.id} eq={eq} />
        ))}
      </Section>

      <Section id="solids" title="幾何體" count={groups.length} ids={solidIds}>
        {groups.map((g) => (
          <SolidGroupRows key={g.solid.id} group={g} />
        ))}
      </Section>

      <Section id="planes" title="平面" count={pls.length} ids={ids(pls)}>
        {pls.map((pl) => (
          <PlaneRow key={pl.id} pl={pl} />
        ))}
      </Section>

      <Section id="points" title="點" count={pts.length} ids={ids(pts)}>
        {pts.map((p) => (
          <PointRow key={p.id} p={p} />
        ))}
      </Section>

      <Section id="vectors" title="向量" count={vecs.length} ids={ids(vecs)}>
        {vecs.map((v) => (
          <VectorRow key={v.id} v={v} />
        ))}
      </Section>

      <Section id="segments" title="線段／直線" count={segs.length} ids={ids(segs)}>
        {segs.map((sg) => (
          <SegmentRow key={sg.id} s={sg} />
        ))}
      </Section>
    </>
  );
}
