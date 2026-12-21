import { LIMITS, type ReinforcementPattern } from '../../state/schema';
import { useStore } from '../../state/store';
import { NumberField, Section, Segmented } from '../controls';

/** Small top-down sketches of each pattern. */
function Thumb({ pattern }: { pattern: ReinforcementPattern }) {
  const spokes = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 2;
      return <line key={i} x1={12} y1={12} x2={12 + 9 * Math.cos(a)} y2={12 - 9 * Math.sin(a)} />;
    });
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" className="thumb" aria-hidden>
      <circle cx={12} cy={12} r={10} className="rim" />
      {pattern === 'radial' && spokes(6)}
      {pattern === 'ring' && (
        <>
          {spokes(6)}
          <circle cx={12} cy={12} r={5.5} />
        </>
      )}
      {pattern === 'grid' &&
        [-5, 0, 5].map((o) => (
          <g key={o}>
            <line x1={12 + o} y1={3} x2={12 + o} y2={21} />
            <line x1={3} y1={12 + o} x2={21} y2={12 + o} />
          </g>
        ))}
    </svg>
  );
}

const PATTERNS: ReinforcementPattern[] = ['none', 'radial', 'ring', 'grid'];
const NAMES: Record<ReinforcementPattern, string> = {
  none: 'None',
  radial: 'Spokes',
  ring: 'Ring + spokes',
  grid: 'Grid',
};

export function ReinforcementSection() {
  const rf = useStore((s) => s.design.reinforcement);
  const base = useStore((s) => s.design.base);
  const update = useStore((s) => s.update);
  const set = (patch: Partial<typeof rf>) => update((d) => Object.assign(d.reinforcement, patch));

  return (
    <Section title="Reinforcement">
      <Segmented
        label="Reinforcement pattern"
        value={rf.pattern}
        onChange={(pattern) => set({ pattern })}
        options={PATTERNS.map((p) => ({
          value: p,
          title: NAMES[p],
          label: (
            <span className="pattern-opt">
              <Thumb pattern={p} />
              <span>{NAMES[p]}</span>
            </span>
          ),
        }))}
      />
      {rf.pattern !== 'none' && (
        <>
          <div className="grid2">
            {(rf.pattern === 'radial' || rf.pattern === 'ring') && (
              <NumberField
                label="Spokes"
                unit=""
                step={1}
                min={LIMITS.ribCount[0]}
                max={LIMITS.ribCount[1]}
                value={rf.count}
                onChange={(v) => set({ count: Math.round(v) })}
              />
            )}
            <NumberField
              label="Rib thickness"
              step={0.1}
              min={LIMITS.ribThickness[0]}
              max={LIMITS.ribThickness[1]}
              value={rf.thickness}
              onChange={(v) => set({ thickness: v })}
            />
            {rf.pattern === 'grid' && (
              <NumberField
                label="Grid spacing"
                step={0.5}
                min={LIMITS.pitch[0]}
                max={LIMITS.pitch[1]}
                value={rf.pitch}
                onChange={(v) => set({ pitch: v })}
              />
            )}
            {rf.pattern === 'ring' && (
              <NumberField
                label="Ring size"
                unit="%"
                step={5}
                min={15}
                max={95}
                value={Math.round(rf.ringRatio * 100)}
                onChange={(v) => set({ ringRatio: v / 100 })}
              />
            )}
          </div>
          <Segmented
            label="Rib height"
            value={rf.heightMode}
            onChange={(heightMode) => set({ heightMode })}
            options={[
              {
                value: 'flush',
                label: 'Flush with ground',
                title: 'Ribs touch the table and carry the load',
              },
              { value: 'custom', label: 'Custom height' },
            ]}
          />
          {rf.heightMode === 'custom' && (
            <NumberField
              label="Rib height"
              title="Measured from the underside of the top floor"
              step={0.1}
              min={0.2}
              max={Math.max(0.2, base.height - base.floor)}
              value={rf.height}
              onChange={(v) => set({ height: v })}
            />
          )}
          <p className="hint">
            Ribs stop the thin top from bending when a miniature presses on it. Flush ribs rest on
            the table like the side wall does.
          </p>
        </>
      )}
    </Section>
  );
}
