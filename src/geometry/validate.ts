/**
 * Design checks shown in the UI, plus the drag clamp. Pure TS (runs on the main thread).
 */
import type { Design, Magnet } from '../state/schema';
import {
  cornerAt,
  innerHalfAt,
  insideOutline,
  nearNotch,
  outerHalfAt,
  pocketDepth,
  pocketOutline,
  pocketRadius,
  type Vec2,
} from './outline';

/** A typical 0.4 mm nozzle: features thinner than one line won't print. */
export const NOZZLE = 0.4;
/** Material that must stay between a pocket and the top face. */
export const MIN_ABOVE_MAGNET = 0.4;
/** Minimum gap between two pockets. */
export const MIN_POCKET_GAP = 0.4;

export type Level = 'error' | 'warn' | 'info';

export interface Issue {
  level: Level;
  /** the magnet the issue belongs to, if any */
  magnetId?: string;
  message: string;
}

/** Can magnet m sit with its centre at (x, y) without its pocket entering the side wall? */
export function fitsAt(d: Design, m: Magnet, x: number, y: number): boolean {
  const b = d.base;
  const zb = Math.max(0, b.height - pocketDepth(m));
  // the base tapers: at the pocket's deepest point the cavity is smallest, so check there
  const half = innerHalfAt(b, zb);
  const corner = cornerAt(b, half, b.wall);
  // notches (Legion bases): keep the pocket out of the wall that surrounds each notch
  const notchMargin = b.wall;
  return pocketOutline(m, x, y).every(
    (p) => insideOutline(b.shape, half, corner, p) && !nearNotch(b, p, notchMargin),
  );
}

/**
 * Clamp a dragged position so the pocket stays inside the base. Moves the point back towards the
 * centre along the drag direction until it fits. Returns null if it doesn't fit even at the centre.
 */
export function clampPosition(d: Design, m: Magnet, x: number, y: number): Vec2 | null {
  if (fitsAt(d, m, x, y)) return [x, y];
  if (!fitsAt(d, m, 0, 0)) return null;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fitsAt(d, m, x * mid, y * mid)) lo = mid;
    else hi = mid;
  }
  return [x * lo, y * lo];
}

export function snap(v: number, step: number): number {
  return step > 0 ? Math.round(v / step) * step : v;
}

export function validate(d: Design): Issue[] {
  const out: Issue[] = [];
  const b = d.base;
  const H = b.height;

  if (b.wall < 2 * NOZZLE)
    out.push({
      level: 'warn',
      message: `Wall ${b.wall} mm is less than two nozzle lines (0.8 mm).`,
    });
  if (b.floor < 2 * NOZZLE)
    out.push({
      level: 'warn',
      message: `Top floor ${b.floor} mm is very thin and may flex or show gaps.`,
    });
  if (b.floor >= H)
    out.push({
      level: 'error',
      message: 'Top floor is as thick as the base: the base will be solid.',
    });
  if (b.top[0] > b.bottom[0] || b.top[1] > b.bottom[1])
    out.push({
      level: 'warn',
      message: 'Top is wider than the bottom: the outside overhangs when printed.',
    });
  if (d.mount.bossWall < NOZZLE)
    out.push({
      level: 'warn',
      message: `Magnet wall ${d.mount.bossWall} mm is below one nozzle line.`,
    });
  const rf = d.reinforcement;
  if (rf.pattern !== 'none' && rf.thickness < NOZZLE)
    out.push({
      level: 'warn',
      message: `Ribs ${rf.thickness} mm thick are below one nozzle line.`,
    });

  const lg = b.shape === 'legion' ? b.legion : undefined;
  if (lg?.lines) {
    if (lg.lineDepth > b.floor - MIN_ABOVE_MAGNET)
      out.push({
        level: 'warn',
        message: `Quadrant lines ${lg.lineDepth} mm deep leave less than ${MIN_ABOVE_MAGNET} mm of top floor.`,
      });
    if (lg.lineWidth < NOZZLE)
      out.push({
        level: 'warn',
        message: `Quadrant lines ${lg.lineWidth} mm wide are below one nozzle line.`,
      });
  }
  if (lg && lg.notches > 0) {
    const rim = outerHalfAt(b, b.height);
    const deepest = Math.max(lg.notchDepth, lg.notchCenterDepth);
    if (deepest + 2 * b.wall >= Math.min(rim[0], rim[1]))
      out.push({
        level: 'warn',
        message: `Notches ${deepest} mm deep reach too far into this base.`,
      });
    if (lg.notchWidth + 2 * b.wall >= Math.min(rim[0], rim[1]) * 2)
      out.push({
        level: 'warn',
        message: `Notches ${lg.notchWidth} mm wide are too wide for this base.`,
      });
  }

  for (const m of d.magnets) {
    const depth = pocketDepth(m);
    const above = H - depth;
    if (above < MIN_ABOVE_MAGNET) {
      out.push({
        level: 'error',
        magnetId: m.id,
        message: `${m.name}: too tall for a ${H} mm base. The pocket would break through the top.`,
      });
    } else if (above < b.floor) {
      out.push({
        level: 'info',
        magnetId: m.id,
        message: `${m.name}: pocket cuts into the top floor (${round(above)} mm left above the magnet).`,
      });
    }
    if (!fitsAt(d, m, m.x, m.y)) {
      out.push({
        level: 'error',
        magnetId: m.id,
        message: fitsAt(d, m, 0, 0)
          ? `${m.name}: too close to the edge. The pocket cuts into the side wall.`
          : `${m.name}: too big for this base.`,
      });
    }
  }

  for (let i = 0; i < d.magnets.length; i++) {
    for (let j = i + 1; j < d.magnets.length; j++) {
      const a = d.magnets[i];
      const c = d.magnets[j];
      const dist = Math.hypot(a.x - c.x, a.y - c.y);
      if (dist < pocketRadius(a) + pocketRadius(c) + MIN_POCKET_GAP) {
        out.push({
          level: dist < pocketRadius(a) + pocketRadius(c) ? 'error' : 'warn',
          magnetId: c.id,
          message: `${a.name} and ${c.name} overlap or are too close together.`,
        });
      }
    }
  }
  return out;
}

const round = (n: number) => Math.round(n * 100) / 100;
