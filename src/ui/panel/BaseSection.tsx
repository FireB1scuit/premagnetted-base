import { CUSTOM_PRESET_ID, presetsFor, type BaseShape } from '../../data/bases';
import { DEFAULT_LEGION, LIMITS, baseFromPreset, type LegionFeatures } from '../../state/schema';
import { useStore } from '../../state/store';
import { NumberField, Section, Segmented, Toggle } from '../controls';

const SHAPES: Array<{ value: BaseShape; label: string; title?: string }> = [
  { value: 'round', label: 'Round' },
  { value: 'oval', label: 'Oval' },
  { value: 'square', label: 'Square' },
  { value: 'rect', label: 'Rect' },
  { value: 'legion', label: 'SW-Legion', title: 'Star Wars: Legion bases' },
];

const NOTCH_OPTIONS: Array<{ value: '0' | '2' | '4'; label: string; title: string }> = [
  { value: '0', label: 'None', title: 'No movement notches' },
  { value: '2', label: '2', title: 'Front and rear' },
  { value: '4', label: '4', title: 'Front, rear, left and right (strafe)' },
];

export function BaseSection() {
  const base = useStore((s) => s.design.base);
  const update = useStore((s) => s.update);
  const setUi = useStore((s) => s.setUi);
  const presets = presetsFor(base.shape).filter(
    (p) => base.shape === 'round' || base.shape === 'oval' || p.shape === base.shape,
  );
  const custom = base.presetId === CUSTOM_PRESET_ID;
  const isLegion = base.shape === 'legion';
  // legion: round bases keep x = y, pill bases edit both
  const square =
    base.shape === 'square' ||
    base.shape === 'round' ||
    (isLegion && base.bottom[0] === base.bottom[1]);
  const legion = base.legion ?? DEFAULT_LEGION;
  /** Legion feature edits: they don't change the footprint, so the preset stays selected. */
  const setLegion = (patch: Partial<LegionFeatures>) =>
    update((d) => {
      d.base.legion = { ...(d.base.legion ?? DEFAULT_LEGION), ...patch };
    });

  const pickPreset = (id: string) => {
    update((d) => {
      d.base =
        id === CUSTOM_PRESET_ID
          ? { ...d.base, presetId: CUSTOM_PRESET_ID }
          : baseFromPreset(id, d.base);
    });
    setUi({ cameraNonce: useStore.getState().ui.cameraNonce + 1 });
  };

  const setShape = (shape: BaseShape) => {
    const first = presetsFor(shape).find((p) => p.shape === shape);
    if (first) pickPreset(first.id);
  };

  /** Edit a size; switches to Custom. For round/square, x and y stay equal. */
  const setSize = (key: 'bottom' | 'top', axis: 0 | 1, v: number) =>
    update((d) => {
      d.base.presetId = CUSTOM_PRESET_ID;
      if (square) d.base[key] = [v, v];
      else d.base[key][axis] = v;
    });

  const [lo, hi] = LIMITS.baseSize;

  return (
    <Section title="Base">
      <Segmented label="Base shape" value={base.shape} options={SHAPES} onChange={setShape} />
      <label className="field">
        <span className="field-label">Size</span>
        <select
          value={base.presetId}
          onChange={(e) => pickPreset(e.target.value)}
          data-testid="base-preset"
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} mm
            </option>
          ))}
          <option value={CUSTOM_PRESET_ID}>Custom…</option>
        </select>
      </label>
      {custom && (
        <div className="grid2">
          <NumberField
            label={square ? 'Bottom Ø' : 'Bottom X'}
            value={base.bottom[0]}
            min={lo}
            max={hi}
            onChange={(v) => setSize('bottom', 0, v)}
          />
          {!square && (
            <NumberField
              label="Bottom Y"
              value={base.bottom[1]}
              min={lo}
              max={hi}
              onChange={(v) => setSize('bottom', 1, v)}
            />
          )}
          <NumberField
            label={square ? 'Top Ø' : 'Top X'}
            value={base.top[0]}
            min={lo}
            max={hi}
            onChange={(v) => setSize('top', 0, v)}
          />
          {!square && (
            <NumberField
              label="Top Y"
              value={base.top[1]}
              min={lo}
              max={hi}
              onChange={(v) => setSize('top', 1, v)}
            />
          )}
          <NumberField
            label="Height"
            value={base.height}
            min={LIMITS.height[0]}
            max={LIMITS.height[1]}
            onChange={(v) =>
              update((d) => {
                d.base.presetId = CUSTOM_PRESET_ID;
                d.base.height = v;
              })
            }
          />
        </div>
      )}
      {!custom && (
        <p className="hint">
          {base.bottom[0] === base.bottom[1]
            ? `Ø${base.bottom[0]}`
            : `${base.bottom[0]}×${base.bottom[1]}`}{' '}
          mm, {base.height} mm tall
          {isLegion &&
            `, ${legion.notches ? `${legion.notches} notches` : 'no notches'}${legion.lines ? ', quadrant lines' : ''}`}
          . Estimated sizes: pick <em>Custom</em> to match your calipers.
        </p>
      )}
      {isLegion && (
        <>
          <div className="field" data-testid="legion-notches">
            <span className="field-label">Movement notches</span>
            <Segmented
              label="Movement notches"
              value={String(legion.notches) as '0' | '2' | '4'}
              options={NOTCH_OPTIONS}
              onChange={(v) => setLegion({ notches: Number(v) as 0 | 2 | 4 })}
            />
          </div>
          {legion.notches > 0 && (
            <div className="grid2">
              <NumberField
                label="Notch width"
                title="Width of the slot the movement tool slides into."
                value={legion.notchWidth}
                min={LIMITS.notchWidth[0]}
                max={LIMITS.notchWidth[1]}
                onChange={(v) => setLegion({ notchWidth: v })}
              />
              <NumberField
                label="Depth at sides"
                title="How far the notch's straight sides reach in from the rim."
                value={legion.notchDepth}
                min={LIMITS.notchDepth[0]}
                max={LIMITS.notchDepth[1]}
                onChange={(v) => setLegion({ notchDepth: v })}
              />
              <NumberField
                label="Depth in middle"
                title="The notch's inner edge bulges back out towards the rim: depth at its middle."
                value={legion.notchCenterDepth}
                min={LIMITS.notchCenterDepth[0]}
                max={LIMITS.notchCenterDepth[1]}
                onChange={(v) => setLegion({ notchCenterDepth: v })}
              />
            </div>
          )}
          <div data-testid="legion-lines">
            <Toggle
              label="Quadrant lines (fire arcs)"
              checked={legion.lines}
              onChange={(v) => setLegion({ lines: v })}
            />
          </div>
          {legion.lines && (
            <div className="grid2">
              <NumberField
                label="Line width"
                value={legion.lineWidth}
                min={LIMITS.lineWidth[0]}
                max={LIMITS.lineWidth[1]}
                onChange={(v) => setLegion({ lineWidth: v })}
              />
              <NumberField
                label="Line depth"
                title="Depth of the engraved lines in the top face."
                value={legion.lineDepth}
                min={LIMITS.lineDepth[0]}
                max={Math.min(LIMITS.lineDepth[1], base.floor)}
                onChange={(v) => setLegion({ lineDepth: v })}
              />
            </div>
          )}
        </>
      )}
      <div className="grid2">
        <NumberField
          label="Top floor"
          title="Thickness of the solid top the miniature stands on. Grows inwards."
          value={base.floor}
          min={LIMITS.floor[0]}
          max={Math.min(LIMITS.floor[1], base.height - 0.2)}
          onChange={(v) => update((d) => void (d.base.floor = v))}
          testId="floor"
        />
        <NumberField
          label="Side wall"
          title="Thickness of the sloped side wall. Grows inwards."
          value={base.wall}
          min={LIMITS.wall[0]}
          max={LIMITS.wall[1]}
          onChange={(v) => update((d) => void (d.base.wall = v))}
          testId="wall"
        />
        {(base.shape === 'square' || base.shape === 'rect') && (
          <NumberField
            label="Corner radius"
            value={base.corner}
            min={0.2}
            max={10}
            onChange={(v) => update((d) => void (d.base.corner = v))}
          />
        )}
      </div>
      <p className="hint">Floor and wall grow inwards, so the outside of the base never changes.</p>
    </Section>
  );
}
