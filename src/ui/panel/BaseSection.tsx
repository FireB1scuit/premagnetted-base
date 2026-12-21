import { CUSTOM_PRESET_ID, presetsFor, type BaseShape } from '../../data/bases';
import { LIMITS, baseFromPreset } from '../../state/schema';
import { useStore } from '../../state/store';
import { NumberField, Section, Segmented } from '../controls';

const SHAPES: Array<{ value: BaseShape; label: string }> = [
  { value: 'round', label: 'Round' },
  { value: 'oval', label: 'Oval' },
  { value: 'square', label: 'Square' },
  { value: 'rect', label: 'Rect' },
];

export function BaseSection() {
  const base = useStore((s) => s.design.base);
  const update = useStore((s) => s.update);
  const setUi = useStore((s) => s.setUi);
  const presets = presetsFor(base.shape).filter(
    (p) => base.shape === 'round' || base.shape === 'oval' || p.shape === base.shape,
  );
  const custom = base.presetId === CUSTOM_PRESET_ID;
  const square = base.shape === 'square' || base.shape === 'round';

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
          mm, {base.height} mm tall. Estimated sizes: pick <em>Custom</em> to match your calipers.
        </p>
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
