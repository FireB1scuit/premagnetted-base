import { useId, useState, type ReactNode } from 'react';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const tidy = (v: number) => String(Math.round(v * 1000) / 1000);

/** Number input in mm. Keeps its own text while typing; commits valid values, clamps on blur. */
export function NumberField({
  label,
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 0.1,
  unit = 'mm',
  title,
  testId,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  title?: string;
  testId?: string;
}) {
  const id = useId();
  // the text being typed; null when not editing, so the field always shows the stored value
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? tidy(value);

  const commit = (s: string, final: boolean) => {
    const v = Number(s.replace(',', '.'));
    if (!Number.isFinite(v) || s.trim() === '') return;
    if (v >= min && v <= max) onChange(v);
    else if (final) {
      const c = clamp(v, min, max);
      onChange(c);
    }
  };

  return (
    <label className="field" htmlFor={id} title={title}>
      <span className="field-label">{label}</span>
      <span className="field-input">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={text}
          step={step}
          min={Number.isFinite(min) ? min : undefined}
          max={Number.isFinite(max) ? max : undefined}
          data-testid={testId}
          onFocus={() => setDraft(tidy(value))}
          onBlur={(e) => {
            commit(e.target.value, true);
            setDraft(null);
          }}
          onChange={(e) => {
            setDraft(e.target.value);
            commit(e.target.value, false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: ReactNode; title?: string }>;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'on' : ''}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Section({
  title,
  children,
  aside,
  defaultOpen = true,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`section ${open ? 'open' : ''}`}>
      <header>
        <button
          type="button"
          className="section-toggle"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          <span className="chev">{open ? '▾' : '▸'}</span>
          {title}
        </button>
        {aside}
      </header>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}
