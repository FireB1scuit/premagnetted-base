import { useState } from 'react';
import { clampPosition, type Issue } from '../../geometry/validate';
import { useIssues } from '../../state/hooks';
import {
  LIMITS,
  MAGNET_SIZES,
  magnetSizeLabel,
  parseMagnetSize,
  type Magnet,
} from '../../state/schema';
import { useStore } from '../../state/store';
import { NumberField, Section } from '../controls';

/** "5x2" text field: commits when the text reads as a magnet size. */
function SizeField({ magnet }: { magnet: Magnet }) {
  const updateMagnet = useStore((s) => s.updateMagnet);
  const label = magnetSizeLabel(magnet);
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const text = draft ?? label;

  const commit = () => {
    const p = parseMagnetSize(text);
    if (!p) {
      setBad(true);
      return;
    }
    setBad(false);
    setDraft(null);
    if (p.kind === 'disc')
      updateMagnet(magnet.id, { kind: 'disc', d: p.d, l: p.d, w: p.d, h: p.h });
    else updateMagnet(magnet.id, { kind: 'block', l: p.l, w: p.w, d: p.l, h: p.h });
  };

  return (
    <label className="field">
      <span
        className="field-label"
        title="Diameter × height (e.g. 5x2), or length × width × height for a block magnet (e.g. 10x5x2)"
      >
        Size
      </span>
      <span className={`field-input ${bad ? 'bad' : ''}`}>
        <input
          value={text}
          data-testid="magnet-size"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
          }}
          placeholder="5x2"
        />
        <span className="unit">mm</span>
      </span>
    </label>
  );
}

function MagnetItem({ magnet, issues }: { magnet: Magnet; issues: Issue[] }) {
  const selected = useStore((s) => s.selectedId === magnet.id);
  const drag = useStore((s) => (s.drag?.id === magnet.id ? s.drag : null));
  const select = useStore((s) => s.select);
  const updateMagnet = useStore((s) => s.updateMagnet);
  const duplicateMagnet = useStore((s) => s.duplicateMagnet);
  const removeMagnet = useStore((s) => s.removeMagnet);
  const design = useStore((s) => s.design);
  const level = issues.some((i) => i.level === 'error')
    ? 'error'
    : issues.some((i) => i.level === 'warn')
      ? 'warn'
      : 'ok';
  const x = drag?.x ?? magnet.x;
  const y = drag?.y ?? magnet.y;

  /** typed positions are clamped like dragged ones */
  const moveTo = (nx: number, ny: number) => {
    const c = clampPosition(design, magnet, nx, ny);
    updateMagnet(magnet.id, { x: c ? round(c[0]) : nx, y: c ? round(c[1]) : ny });
  };

  return (
    <li className={`magnet ${selected ? 'selected' : ''} ${level}`} data-testid="magnet-item">
      <div className="magnet-head" onClick={() => select(selected ? null : magnet.id)}>
        <span className={`dot ${level}`} aria-hidden />
        <span className="magnet-name">{magnet.name}</span>
        <span className="magnet-size">{magnetSizeLabel(magnet)} mm</span>
        <span className="magnet-pos">
          {fmt(x)}, {fmt(y)}
        </span>
      </div>
      {selected && (
        <div className="magnet-body">
          <label className="field">
            <span className="field-label">Name</span>
            <span className="field-input">
              <input
                value={magnet.name}
                onChange={(e) => updateMagnet(magnet.id, { name: e.target.value })}
              />
            </span>
          </label>
          <SizeField magnet={magnet} />
          <div className="grid2">
            <NumberField
              label="X"
              value={x}
              step={0.5}
              onChange={(v) => moveTo(v, magnet.y)}
              testId="magnet-x"
            />
            <NumberField
              label="Y"
              value={y}
              step={0.5}
              onChange={(v) => moveTo(magnet.x, v)}
              testId="magnet-y"
            />
            {magnet.kind === 'block' && (
              <NumberField
                label="Rotation"
                unit="°"
                step={15}
                min={-360}
                max={360}
                value={magnet.rot}
                onChange={(v) => updateMagnet(magnet.id, { rot: v })}
              />
            )}
            <NumberField
              label="Fit clearance"
              title="Added to the pocket diameter (and length/width). Raise it if magnets don't go in."
              value={magnet.fitTol}
              step={0.05}
              min={LIMITS.tol[0]}
              max={LIMITS.tol[1]}
              onChange={(v) => updateMagnet(magnet.id, { fitTol: v })}
            />
            <NumberField
              label="Depth clearance"
              title="Added to the pocket depth, so the magnet ends flush or just below the ground side."
              value={magnet.depthTol}
              step={0.05}
              min={LIMITS.tol[0]}
              max={LIMITS.tol[1]}
              onChange={(v) => updateMagnet(magnet.id, { depthTol: v })}
            />
          </div>
          <div className="row-buttons">
            <button type="button" onClick={() => moveTo(0, 0)}>
              Centre
            </button>
            <button type="button" onClick={() => duplicateMagnet(magnet.id)}>
              Duplicate
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => removeMagnet(magnet.id)}
              data-testid="magnet-delete"
            >
              Delete
            </button>
          </div>
          <p className="hint">
            Drag the magnet in the 3D view to move it. It only moves flat across the base.
          </p>
        </div>
      )}
      {issues.length > 0 && (
        <ul className="issues">
          {issues.map((i, k) => (
            <li key={k} className={i.level}>
              {i.message}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function MagnetsSection() {
  const magnets = useStore((s) => s.design.magnets);
  const mount = useStore((s) => s.design.mount);
  const update = useStore((s) => s.update);
  const addMagnet = useStore((s) => s.addMagnet);
  const issues = useIssues();
  const [custom, setCustom] = useState('');

  const addCustom = () => {
    const p = parseMagnetSize(custom);
    if (!p) return;
    addMagnet(
      p.kind === 'disc'
        ? { kind: 'disc', d: p.d, h: p.h }
        : { kind: 'block', l: p.l, w: p.w, h: p.h },
    );
    setCustom('');
  };

  return (
    <Section title={`Magnets (${magnets.length})`}>
      <ul className="magnet-list">
        {magnets.map((m) => (
          <MagnetItem key={m.id} magnet={m} issues={issues.filter((i) => i.magnetId === m.id)} />
        ))}
      </ul>
      {magnets.length === 0 && <p className="hint">No magnets yet. Add one below.</p>}
      <div className="chips" aria-label="Add a magnet">
        {MAGNET_SIZES.map(([d, h]) => (
          <button
            key={`${d}x${h}`}
            type="button"
            className="chip"
            onClick={() => addMagnet({ kind: 'disc', d, h })}
            data-testid={`add-${d}x${h}`}
          >
            + {d}×{h}
          </button>
        ))}
      </div>
      <div className="add-custom">
        <input
          value={custom}
          placeholder="Other size, e.g. 4x1.5 or 10x5x2"
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addCustom();
          }}
          aria-label="Custom magnet size"
        />
        <button type="button" onClick={addCustom} disabled={!parseMagnetSize(custom)}>
          Add
        </button>
      </div>
      <div className="grid2 mount">
        <NumberField
          label="Magnet wall"
          title="Wall around each pocket. It is joined to the top floor and runs up to the ground side."
          value={mount.bossWall}
          step={0.1}
          min={LIMITS.bossWall[0]}
          max={LIMITS.bossWall[1]}
          onChange={(v) => update((d) => void (d.mount.bossWall = v))}
        />
      </div>
    </Section>
  );
}

const round = (n: number) => Math.round(n * 100) / 100;
const fmt = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
