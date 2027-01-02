/**
 * Base presets (copied from nameplate-forge/src/data/bases.ts).
 *
 * TODO(measure): top sizes and heights are NOT caliper-measured yet. They use the placeholder rule
 * top = bottom − 3.4 mm (per axis), height = 4.0 mm (≤ 60 mm) / 5.0 mm (> 60 mm).
 * Users can correct any preset with Custom; the UI says these are estimates.
 */

/** 'legion' = Star Wars: Legion bases (round, or a pill when x ≠ y), with optional notches + lines */
export type BaseShape = 'round' | 'oval' | 'square' | 'rect' | 'legion';

/** Which Legion features a preset has. Notch/line sizes live in the design (schema.ts). */
export interface LegionPresetFeatures {
  /** movement-tool notches in the rim: 2 = front + rear, 4 = also left + right */
  notches: 0 | 2 | 4;
  /** engraved quadrant (fire-arc) lines on the top face */
  lines: boolean;
}

export interface BasePreset {
  id: string;
  shape: BaseShape;
  label: string;
  /** bottom size [x, y] (mm); round: x == y */
  bottom: [number, number];
  /** top size [x, y] (mm) — PLACEHOLDER until measured */
  top: [number, number];
  /** rim height (mm) — PLACEHOLDER until measured */
  height: number;
  /** true while the dimensions come from the placeholder rule */
  unmeasured: boolean;
  /** Star Wars: Legion features (legion shape only) */
  legion?: LegionPresetFeatures;
}

const INSET = 3.4;

/** Placeholder rule (largest side decides the height). */
export function placeholderDims(bottom: [number, number]): {
  top: [number, number];
  height: number;
} {
  return {
    top: [round2(bottom[0] - INSET), round2(bottom[1] - INSET)],
    height: Math.max(bottom[0], bottom[1]) <= 60 ? 4.0 : 5.0,
  };
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

function make(id: string, shape: BaseShape, x: number, y = x, label?: string): BasePreset {
  const bottom: [number, number] = [x, y];
  return {
    id,
    shape,
    label: label ?? (x === y ? String(x) : `${x}×${y}`),
    bottom,
    ...placeholderDims(bottom),
    unmeasured: true,
  };
}

export const ROUND_PRESETS: BasePreset[] = [
  make('r25', 'round', 25),
  make('r28', 'round', 28.5),
  make('r32', 'round', 32),
  make('r40', 'round', 40),
  make('r50', 'round', 50),
  make('r60', 'round', 60),
  make('r80', 'round', 80),
  make('r90', 'round', 90),
  make('r100', 'round', 100),
  make('r130', 'round', 130),
  make('r160', 'round', 160),
];

export const OVAL_PRESETS: BasePreset[] = [
  make('o60x35', 'oval', 60, 35),
  make('o75x42', 'oval', 75, 42),
  make('o90x52', 'oval', 90, 52),
  make('o105x70', 'oval', 105, 70),
  make('o120x92', 'oval', 120, 92),
  make('o150x95', 'oval', 150, 95),
  make('o170x105', 'oval', 170, 105),
];

export const SQUARE_PRESETS: BasePreset[] = [
  make('s20', 'square', 20),
  make('s25', 'square', 25),
  make('q25x50', 'rect', 50, 25, '25×50'),
  make('q50x100', 'rect', 100, 50, '50×100'),
];

/**
 * Star Wars: Legion. Diameters are the official / Litko sizes; heights, the slight side taper and
 * the notch size are estimates (no published measurements), so these are marked unmeasured too.
 * Legion bases have near-vertical sides.
 */
function legion(
  id: string,
  x: number,
  y: number,
  height: number,
  features: LegionPresetFeatures,
  name: string,
): BasePreset {
  const size = x === y ? String(x) : `${Math.min(x, y)}×${Math.max(x, y)}`;
  return {
    id,
    shape: 'legion',
    label: `${size} (${name})`,
    bottom: [x, y],
    top: [round2(x - 0.6), round2(y - 0.6)],
    height,
    unmeasured: true,
    legion: features,
  };
}

const PLAIN: LegionPresetFeatures = { notches: 0, lines: false };
const NOTCHED: LegionPresetFeatures = { notches: 2, lines: true };
const NOTCHED4: LegionPresetFeatures = { notches: 4, lines: true };

export const LEGION_PRESETS: BasePreset[] = [
  legion('l27', 27, 27, 3.5, PLAIN, 'small, troopers'),
  legion('l50', 50, 50, 4, NOTCHED, 'medium, speeders & cavalry'),
  legion('l70', 70, 70, 4, NOTCHED, 'large, light walkers'),
  legion('l100', 100, 100, 4, NOTCHED, 'huge, heavy vehicles'),
  legion('l120', 120, 120, 5, NOTCHED, 'tank'),
  legion('l150', 150, 150, 5, NOTCHED4, 'tank, strafe notches'),
  legion('l100x150', 150, 100, 5, NOTCHED, 'pill'),
  legion('l100x175', 175, 100, 5, NOTCHED, 'pill'),
];

export const ALL_PRESETS: BasePreset[] = [
  ...ROUND_PRESETS,
  ...OVAL_PRESETS,
  ...SQUARE_PRESETS,
  ...LEGION_PRESETS,
];

export const CUSTOM_PRESET_ID = 'custom';

export function findPreset(id: string): BasePreset | undefined {
  return ALL_PRESETS.find((p) => p.id === id);
}

export function presetsFor(shape: BaseShape): BasePreset[] {
  switch (shape) {
    case 'round':
      return ROUND_PRESETS;
    case 'oval':
      return OVAL_PRESETS;
    case 'square':
    case 'rect':
      return SQUARE_PRESETS;
    case 'legion':
      return LEGION_PRESETS;
  }
}
