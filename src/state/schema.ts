/**
 * The design document: everything needed to rebuild a base. Plain JSON, so it can be stored in the
 * share URL. All sizes are millimetres.
 *
 * Coordinate system (geometry + export): Z-up. z = 0 is the TOP face of the base (the side the
 * miniature stands on). That face sits on the print bed, so the model is exported print-ready,
 * upside down. z = H is the ground side, which rests on the table when the base is in use.
 * Magnet pockets open at z = H, so a magnet sits flush with the table.
 */
import { ROUND_PRESETS, findPreset, type BaseShape } from '../data/bases';

export type { BaseShape };

export interface BaseSpec {
  shape: BaseShape;
  /** preset id, or 'custom' */
  presetId: string;
  /** footprint on the table (ground side, z = H) [x, y] */
  bottom: [number, number];
  /** top face (miniature side, z = 0) [x, y] */
  top: [number, number];
  /** overall height H */
  height: number;
  /** thickness of the solid top plate. Grows inwards, the outside never changes */
  floor: number;
  /** thickness of the sloped side wall, measured square to the wall */
  wall: number;
  /** corner radius for square/rect bases (top face) */
  corner: number;
  /** Star Wars: Legion notches and quadrant lines (legion shape only) */
  legion?: LegionFeatures;
}

export interface LegionFeatures {
  /** movement-tool notches: 2 = front (+Y) and rear, 4 = also left and right */
  notches: 0 | 2 | 4;
  /** notch width across the slot */
  notchWidth: number;
  /** how far the notch's straight sides reach in from the rim */
  notchDepth: number;
  /** depth in the middle: the inner edge bulges back out towards the rim */
  notchCenterDepth: number;
  /** engraved quadrant lines on the top face, at ±45° (the 90° fire-arc boundaries) */
  lines: boolean;
  lineWidth: number;
  lineDepth: number;
}

/** Notch sizes measured on an official base (0.61" = 15.5 mm wide); line sizes are estimates. */
export const DEFAULT_LEGION: LegionFeatures = {
  notches: 2,
  notchWidth: 15.5,
  notchDepth: 6,
  notchCenterDepth: 3,
  lines: true,
  lineWidth: 0.6,
  lineDepth: 0.4,
};

export type MagnetKind = 'disc' | 'block';

export interface Magnet {
  id: string;
  name: string;
  kind: MagnetKind;
  /** disc diameter */
  d: number;
  /** block length (x before rotation) */
  l: number;
  /** block width (y before rotation) */
  w: number;
  /** magnet height (thickness) */
  h: number;
  /** centre position on the base, in the base plane */
  x: number;
  y: number;
  /** block rotation in degrees (ignored for discs) */
  rot: number;
  /** extra clearance added to the pocket diameter / length / width */
  fitTol: number;
  /** extra clearance added to the pocket depth */
  depthTol: number;
}

export type ReinforcementPattern = 'none' | 'radial' | 'ring' | 'grid';

export interface Reinforcement {
  pattern: ReinforcementPattern;
  /** number of radial ribs (radial and ring patterns) */
  count: number;
  /** rib thickness */
  thickness: number;
  /** grid spacing */
  pitch: number;
  /** ring size as a fraction of the cavity (ring pattern) */
  ringRatio: number;
  /** 'flush' = ribs reach the ground side and carry the load; 'custom' = ribs end at `height` */
  heightMode: 'flush' | 'custom';
  /** rib height above the floor (custom mode) */
  height: number;
}

export interface Mount {
  /** wall around each magnet pocket */
  bossWall: number;
  /** defaults for new magnets */
  fitTol: number;
  depthTol: number;
}

export interface Design {
  v: 1;
  base: BaseSpec;
  magnets: Magnet[];
  reinforcement: Reinforcement;
  mount: Mount;
}

export const DEFAULT_MOUNT: Mount = { bossWall: 1.0, fitTol: 0.2, depthTol: 0.1 };

export const DEFAULT_FLOOR = 1.2;
export const DEFAULT_WALL = 1.2;

/** Hard limits used by the UI inputs. */
export const LIMITS = {
  baseSize: [10, 200],
  height: [1.5, 15],
  floor: [0.4, 5],
  wall: [0.4, 5],
  magnetSize: [1, 60],
  magnetHeight: [0.5, 15],
  tol: [0, 1],
  bossWall: [0.4, 4],
  ribThickness: [0.4, 4],
  ribCount: [2, 16],
  pitch: [3, 50],
  notchWidth: [3, 30],
  notchDepth: [1, 20],
  notchCenterDepth: [0, 20],
  lineWidth: [0.3, 2],
  lineDepth: [0.2, 2],
} as const;

/** Common hobby magnet sizes, shown as quick chips. */
export const MAGNET_SIZES: Array<[number, number]> = [
  [3, 2],
  [5, 2],
  [6, 2],
  [8, 2],
  [10, 2],
  [10, 3],
];

export function baseFromPreset(
  id: string,
  keep?: Pick<BaseSpec, 'floor' | 'wall' | 'corner'>,
): BaseSpec {
  const p = findPreset(id) ?? ROUND_PRESETS[2];
  return {
    shape: p.shape,
    presetId: p.id,
    bottom: [...p.bottom],
    top: [...p.top],
    height: p.height,
    floor: keep?.floor ?? DEFAULT_FLOOR,
    wall: keep?.wall ?? DEFAULT_WALL,
    corner: keep?.corner ?? 1,
    ...(p.legion ? { legion: { ...DEFAULT_LEGION, ...p.legion } } : {}),
  };
}

let idCounter = 0;
export function newId(): string {
  idCounter += 1;
  return `m${Date.now().toString(36)}${idCounter.toString(36)}`;
}

export function makeMagnet(
  size: { kind: MagnetKind; d?: number; l?: number; w?: number; h: number },
  mount: Mount,
  index: number,
  at: [number, number] = [0, 0],
): Magnet {
  const d = size.d ?? size.l ?? 5;
  return {
    id: newId(),
    name: `Magnet ${index}`,
    kind: size.kind,
    d,
    l: size.l ?? d,
    w: size.w ?? d,
    h: size.h,
    x: at[0],
    y: at[1],
    rot: 0,
    fitTol: mount.fitTol,
    depthTol: mount.depthTol,
  };
}

export function defaultDesign(): Design {
  return {
    v: 1,
    base: baseFromPreset('r32'),
    magnets: [makeMagnet({ kind: 'disc', d: 5, h: 2 }, DEFAULT_MOUNT, 1)],
    reinforcement: {
      pattern: 'radial',
      count: 6,
      thickness: 1.0,
      pitch: 8,
      ringRatio: 0.6,
      heightMode: 'flush',
      height: 1.5,
    },
    mount: { ...DEFAULT_MOUNT },
  };
}

/** "5x2", "5.0 x 2.0mm", "10×5×2" → magnet size. Returns null when it can't be read. */
export function parseMagnetSize(
  text: string,
):
  | { kind: 'disc'; d: number; h: number }
  | { kind: 'block'; l: number; w: number; h: number }
  | null {
  const nums = text
    .toLowerCase()
    .replace(/mm/g, '')
    .replace(/,/g, '.')
    .split(/[x×*\s]+/)
    .filter((s) => s.length > 0)
    .map(Number);
  if (nums.some((n) => !Number.isFinite(n) || n <= 0)) return null;
  if (nums.length === 2) return { kind: 'disc', d: nums[0], h: nums[1] };
  if (nums.length === 3) return { kind: 'block', l: nums[0], w: nums[1], h: nums[2] };
  return null;
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function magnetSizeLabel(m: Pick<Magnet, 'kind' | 'd' | 'l' | 'w' | 'h'>): string {
  return m.kind === 'disc' ? `${fmt(m.d)}x${fmt(m.h)}` : `${fmt(m.l)}x${fmt(m.w)}x${fmt(m.h)}`;
}

export function baseLabel(b: BaseSpec): string {
  const [x, y] = b.bottom;
  return x === y ? `${fmt(x)}mm` : `${fmt(x)}x${fmt(y)}mm`;
}

/** Download filename, e.g. base-32mm-2x5x2.stl */
export function exportFilename(d: Design, ext: 'stl' | '3mf'): string {
  const groups = new Map<string, number>();
  for (const m of d.magnets) {
    const k = magnetSizeLabel(m);
    groups.set(k, (groups.get(k) ?? 0) + 1);
  }
  const mags = [...groups].map(([k, n]) => `${n}x${k}`).join('-');
  const shape = d.base.shape === 'round' ? '' : `${d.base.shape}-`;
  return `base-${shape}${baseLabel(d.base)}${mags ? `-${mags}` : ''}.${ext}`;
}

/** Fill in missing / invalid fields of a loaded design (share links from older versions). */
export function normalizeDesign(raw: unknown): Design | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Design>;
  const def = defaultDesign();
  if (!r.base || !Array.isArray(r.magnets)) return null;
  const num = (v: unknown, fb: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
  const base: BaseSpec = { ...def.base, ...r.base };
  if (!['round', 'oval', 'square', 'rect', 'legion'].includes(base.shape)) return null;
  if (base.shape === 'legion') {
    const l = (r.base.legion ?? {}) as Partial<LegionFeatures>;
    base.legion = {
      notches: l.notches === 0 || l.notches === 4 ? l.notches : DEFAULT_LEGION.notches,
      notchWidth: num(l.notchWidth, DEFAULT_LEGION.notchWidth),
      notchDepth: num(l.notchDepth, DEFAULT_LEGION.notchDepth),
      notchCenterDepth: num(l.notchCenterDepth, DEFAULT_LEGION.notchCenterDepth),
      lines: typeof l.lines === 'boolean' ? l.lines : DEFAULT_LEGION.lines,
      lineWidth: num(l.lineWidth, DEFAULT_LEGION.lineWidth),
      lineDepth: num(l.lineDepth, DEFAULT_LEGION.lineDepth),
    };
  } else {
    delete base.legion;
  }
  const mount: Mount = { ...def.mount, ...(r.mount ?? {}) };
  const magnets: Magnet[] = r.magnets.map((m, i) => {
    const mm = m as Partial<Magnet>;
    return {
      id: typeof mm.id === 'string' ? mm.id : newId(),
      name: typeof mm.name === 'string' ? mm.name : `Magnet ${i + 1}`,
      kind: mm.kind === 'block' ? 'block' : 'disc',
      d: num(mm.d, 5),
      l: num(mm.l, num(mm.d, 5)),
      w: num(mm.w, num(mm.d, 5)),
      h: num(mm.h, 2),
      x: num(mm.x, 0),
      y: num(mm.y, 0),
      rot: num(mm.rot, 0),
      fitTol: num(mm.fitTol, mount.fitTol),
      depthTol: num(mm.depthTol, mount.depthTol),
    };
  });
  return {
    v: 1,
    base,
    magnets,
    reinforcement: { ...def.reinforcement, ...(r.reinforcement ?? {}) },
    mount,
  };
}
