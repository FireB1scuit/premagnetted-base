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
 * Movement-tool notches (Star Wars: Legion). Seen from above a notch is a slot `notchWidth` wide
 * with straight, parallel sides that reach `notchDepth` in from the rim. Its inner edge is an arc
 * that bulges back out towards the rim, so the notch is only `notchCenterDepth` deep in the middle.
 * The slot runs well past the rim so the cut is clean.
 */
export interface Notch {
  /** closed outline (CCW) */
  poly: Vec2[];
}

/** Notch directions: front (+Y) and rear, plus left and right for 4 notches. */
const NOTCH_ANGLES: Record<0 | 2 | 4, number[]> = {
  0: [],
  2: [90, 270],
  4: [0, 90, 180, 270],
};

/** Distance from the centre to the rim at sideways offset v, along the notch direction. */
function rimAlong(shape: BaseShape, half: Vec2, radial: 0 | 1, v: number): number {
  const R = half[radial];
  const other = half[radial === 0 ? 1 : 0];
  if (shape !== 'legion') return R;
  // stadium: flat side (the radial axis is the short one) or a round end
  const { r } = stadium(half);
  if (R <= other) return R; // the notch sits on a flat side (or a circle, handled below)
  const c = R - r; // the end circle's centre
  return c + Math.sqrt(Math.max(0, r * r - v * v));
}

export function notches(b: BaseSpec, arcSegments = 24): Notch[] {
  if (b.shape !== 'legion' || !b.legion) return [];
  const l = b.legion;
  const rim = outerHalfAt(b, b.height);
  const hw = l.notchWidth / 2;
  return (NOTCH_ANGLES[l.notches] ?? []).map((deg): Notch => {
    const a = (deg * Math.PI) / 180;
    const u: Vec2 = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
    const w: Vec2 = [-u[1], u[0]]; // sideways
    const radial: 0 | 1 = u[0] !== 0 ? 0 : 1;
    const circle = Math.abs(rim[0] - rim[1]) < 1e-9;
    const rimAt = (v: number) =>
      circle ? Math.sqrt(Math.max(0, rim[0] ** 2 - v * v)) : rimAlong(b.shape, rim, radial, v);
    // depths are measured from the rim at that point: sides at ±hw, middle at 0
    const sSide = rimAt(hw) - l.notchDepth;
    const sMid = rimAt(0) - l.notchCenterDepth;
    const far = rimAt(0) + 2;
    const local: Vec2[] = []; // [s along u, v along w]
    local.push([far, -hw], [sSide, -hw]);
    if (Math.abs(sMid - sSide) < 1e-6) {
      local.push([sSide, hw]);
    } else {
      // circle through (sSide, ±hw) and (sMid, 0), centre on the axis at s = c
      const c = (sMid * sMid - sSide * sSide - hw * hw) / (2 * (sMid - sSide));
      const rho = Math.abs(sMid - c);
      const dir = Math.sign(sMid - c);
      const t0 = Math.asin(Math.min(1, hw / rho));
      for (let i = 1; i <= arcSegments; i++) {
        const t = -t0 + (2 * t0 * i) / arcSegments;
        local.push([c + dir * rho * Math.cos(t), rho * Math.sin(t)]);
      }
    }
    local.push([far, hw]);
    const poly = local.map(([sa, va]): Vec2 => [u[0] * sa + w[0] * va, u[1] * sa + w[1] * va]);
    if (polygonArea(poly) < 0) poly.reverse();
    return { poly };
  });
}

function polygonArea(poly: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

export function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

/** Does point p lie inside a notch, or within `margin` of one? */
export function nearNotch(b: BaseSpec, p: Vec2, margin = 0): boolean {
  return notches(b).some(
    ({ poly }) =>
      pointInPolygon(p, poly) ||
      poly.some((q, i) => distToSegment(p, q, poly[(i + 1) % poly.length]) < margin),
  );
}

/** Angles (degrees) of the engraved quadrant lines: the 90° fire-arc boundaries, between notches. */
export function quadrantLineAngles(b: BaseSpec): number[] {
  return b.shape === 'legion' && b.legion?.lines ? [45, -45] : [];
}
