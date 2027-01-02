/**
 * Pure 2D/3D maths shared by the CSG build (worker) and the live validation (main thread).
 * No wasm here, so it is cheap to call on every pointer move.
 */
import type { BaseShape, BaseSpec, Magnet } from '../state/schema';

export type Vec2 = [number, number];

/** Outer half-size of the base at height z (z = 0 top face, z = H ground side). */
export function outerHalfAt(b: BaseSpec, z: number): Vec2 {
  const t = z / b.height;
  return [
    (b.top[0] + (b.bottom[0] - b.top[0]) * t) / 2,
    (b.top[1] + (b.bottom[1] - b.top[1]) * t) / 2,
  ];
}

/**
 * Horizontal wall offset per axis. `wall` is measured square to the sloped wall, so the
 * horizontal inset is wall / cos(slope).
 */
export function wallInset(b: BaseSpec): Vec2 {
  const sx = (b.bottom[0] - b.top[0]) / 2 / b.height;
  const sy = (b.bottom[1] - b.top[1]) / 2 / b.height;
  return [b.wall * Math.sqrt(1 + sx * sx), b.wall * Math.sqrt(1 + sy * sy)];
}

/** Half-size of the hollow (cavity) at height z. */
export function innerHalfAt(b: BaseSpec, z: number): Vec2 {
  const o = outerHalfAt(b, z);
  const w = wallInset(b);
  return [Math.max(0.1, o[0] - w[0]), Math.max(0.1, o[1] - w[1])];
}

/** Corner radius at a given half-size, for square/rect bases (scales with the base). */
export function cornerAt(b: BaseSpec, half: Vec2, inset = 0): number {
  if (b.shape === 'round' || b.shape === 'oval' || b.shape === 'legion') return 0;
  return Math.max(0.2, Math.min(b.corner - inset, half[0] - 0.01, half[1] - 0.01));
}

/** Closed outline (CCW) of the base shape with the given half-size. */
export function outlinePoints(
  shape: BaseShape,
  half: Vec2,
  corner: number,
  segments = 128,
): Vec2[] {
  const [hx, hy] = half;
  const pts: Vec2[] = [];
  if (shape === 'round' || shape === 'oval') {
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push([hx * Math.cos(a), hy * Math.sin(a)]);
    }
    return pts;
  }
  if (shape === 'legion') return stadiumPoints(half, segments);
  const r = Math.max(0.01, Math.min(corner, hx, hy));
  const per = Math.max(2, Math.round(segments / 16));
  const corners: Array<[number, number, number]> = [
    [hx - r, hy - r, 0],
    [-hx + r, hy - r, Math.PI / 2],
    [-hx + r, -hy + r, Math.PI],
    [hx - r, -hy + r, (3 * Math.PI) / 2],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= per; i++) {
      const a = a0 + (i / per) * (Math.PI / 2);
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return pts;
}

/**
 * Is point p inside the outline (half-size `half`), keeping at least `margin` from the edge?
 * Exact for rounded rectangles, a close approximation for ellipses.
 */
export function insideOutline(
  shape: BaseShape,
  half: Vec2,
  corner: number,
  p: Vec2,
  margin = 0,
): boolean {
  const [hx, hy] = [half[0] - margin, half[1] - margin];
  if (hx <= 0 || hy <= 0) return false;
  if (shape === 'round' || shape === 'oval') {
    return (p[0] / hx) ** 2 + (p[1] / hy) ** 2 <= 1 + 1e-9;
  }
  if (shape === 'legion') {
    const { r, ax, ay } = stadium([hx, hy]);
    return distToSegment(p, [-ax, -ay], [ax, ay]) <= r + 1e-9;
  }
  const r = Math.max(0, Math.min(corner - margin, hx, hy));
  const qx = Math.abs(p[0]) - (hx - r);
  const qy = Math.abs(p[1]) - (hy - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
  return outside - r <= 1e-9;
}

/** Pocket size (with clearance). */
export function pocketSize(
  m: Magnet,
): { kind: 'disc'; r: number } | { kind: 'block'; l: number; w: number } {
  return m.kind === 'disc'
    ? { kind: 'disc', r: (m.d + m.fitTol) / 2 }
    : { kind: 'block', l: m.l + m.fitTol, w: m.w + m.fitTol };
}

export function pocketDepth(m: Magnet): number {
  return m.h + m.depthTol;
}

/** Radius of the circle that encloses the pocket (for overlap tests and clamping). */
export function pocketRadius(m: Magnet): number {
  const s = pocketSize(m);
  return s.kind === 'disc' ? s.r : Math.hypot(s.l, s.w) / 2;
}

/** Pocket outline, offset outwards by `grow`, at position (x, y). */
export function pocketOutline(m: Magnet, x: number, y: number, grow = 0, segments = 32): Vec2[] {
  const s = pocketSize(m);
  if (s.kind === 'disc') {
    const r = s.r + grow;
    return Array.from({ length: segments }, (_, i): Vec2 => {
      const a = (i / segments) * Math.PI * 2;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    });
  }
  const hl = s.l / 2 + grow;
  const hw = s.w / 2 + grow;
  const a = (m.rot * Math.PI) / 180;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  // corners plus edge mid-points, so long blocks are tested along their sides too
  const local: Vec2[] = [];
  const n = 4;
  for (let i = 0; i <= n; i++) {
    const t = -1 + (2 * i) / n;
    local.push([hl * t, hw], [hl * t, -hw], [hl, hw * t], [-hl, hw * t]);
  }
  return local.map(([px, py]): Vec2 => [x + px * c - py * sn, y + px * sn + py * c]);
}

/**
 * Stadium ("pill") with half-size `half`: two semicircles joined by straight sides along the longer
 * axis. With equal sides it is a circle. Returns the end radius and the half-length of the spine.
 */
function stadium(half: Vec2): { r: number; ax: number; ay: number } {
  const [hx, hy] = half;
  const r = Math.min(hx, hy);
  return hx >= hy ? { r, ax: hx - r, ay: 0 } : { r, ax: 0, ay: hy - r };
}

function stadiumPoints(half: Vec2, segments: number): Vec2[] {
  const { r, ax, ay } = stadium(half);
  if (ax === 0 && ay === 0) {
    return Array.from({ length: segments }, (_, i): Vec2 => {
      const a = (i / segments) * Math.PI * 2;
      return [r * Math.cos(a), r * Math.sin(a)];
    });
  }
  // two half circles; the long axis sets where each one starts
  const per = Math.max(8, Math.round(segments / 2));
  const a0 = ax > 0 ? -Math.PI / 2 : 0;
  const pts: Vec2[] = [];
  for (const [cx, cy, start] of [
    [ax, ay, a0],
    [-ax, -ay, a0 + Math.PI],
  ] as const) {
    for (let i = 0; i <= per; i++) {
      const a = start + (i / per) * Math.PI;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return pts;
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t =
    len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * A movement-tool notch (Star Wars: Legion) as a capsule: centre segment a→b and radius r. The
 * inner end is rounded and sits `notchDepth` inside the ground-side rim; the outer end is well past
 * the rim so the cut is clean.
 */
export interface Notch {
  a: Vec2;
  b: Vec2;
  r: number;
}

/** Notch directions: front (+Y) and rear, plus left and right for 4 notches. */
const NOTCH_ANGLES: Record<0 | 2 | 4, number[]> = {
  0: [],
  2: [90, 270],
  4: [0, 90, 180, 270],
};

export function notches(b: BaseSpec): Notch[] {
  if (b.shape !== 'legion' || !b.legion) return [];
  const l = b.legion;
  const rim = outerHalfAt(b, b.height);
  const r = l.notchWidth / 2;
  return (NOTCH_ANGLES[l.notches] ?? []).map((deg): Notch => {
    const a = (deg * Math.PI) / 180;
    const u: Vec2 = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
    const R = u[0] !== 0 ? rim[0] : rim[1];
    const s0 = R - l.notchDepth + r;
    const s1 = R + l.notchWidth + 2;
    return { a: [u[0] * s0, u[1] * s0], b: [u[0] * s1, u[1] * s1], r };
  });
}

/** Closed outline (CCW) of a notch, grown by `grow`. */
export function notchOutline(n: Notch, grow = 0, segments = 32): Vec2[] {
  const r = n.r + grow;
  const ang = Math.atan2(n.b[1] - n.a[1], n.b[0] - n.a[0]);
  const per = Math.max(4, Math.round(segments / 2));
  const pts: Vec2[] = [];
  // rounded end around b, then around a
  for (const [c, start] of [
    [n.b, ang - Math.PI / 2],
    [n.a, ang + Math.PI / 2],
  ] as const) {
    for (let i = 0; i <= per; i++) {
      const t = start + (i / per) * Math.PI;
      pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
    }
  }
  return pts;
}

/** Does point p come within `margin` of any notch? */
export function nearNotch(b: BaseSpec, p: Vec2, margin = 0): boolean {
  return notches(b).some((n) => distToSegment(p, n.a, n.b) < n.r + margin);
}

/** Angles (degrees) of the engraved quadrant lines: the 90° fire-arc boundaries, between notches. */
export function quadrantLineAngles(b: BaseSpec): number[] {
  return b.shape === 'legion' && b.legion?.lines ? [45, -45] : [];
}
