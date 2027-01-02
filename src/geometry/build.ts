/**
 * Builds the base solid with manifold-3d. Runs in the worker (and in node for tests).
 *
 * Z-up, z = 0 is the top face (on the print bed), z = H is the ground side. See state/schema.ts.
 *
 *   outer    = hull(top outline @ 0, bottom outline @ H)
 *   cavity   = hull(inner outline @ floor, inner outline @ H+)          (open on the ground side)
 *   shell    = outer − cavity
 *   adds     = (bosses ∪ ribs ∪ notch walls) ∩ clip
 *                                          clip = cavity grown slightly into the wall, capped at H
 *   solid    = (shell ∪ adds) − cuts       cuts = pockets ∪ notches ∪ grooves, last so nothing
 *                                          can fill them
 *
 * Star Wars: Legion bases: the outline is not convex once notched, so the hull stays round and the
 * notches are cut through the full height afterwards; a notch wall (the notch grown by `wall`)
 * keeps the hollow closed around it. Quadrant lines are shallow grooves in the top face (z = 0).
 *
 * Every shape is convex or a 2D extrusion, so the model prints top-face-down with no supports.
 */
import type { CrossSection, Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d';
import type { BaseSpec, Design, Magnet } from '../state/schema';
import {
  cornerAt,
  notches,
  quadrantLineAngles,
  innerHalfAt,
  outerHalfAt,
  outlinePoints,
  pocketDepth,
  pocketSize,
  type Vec2,
} from './outline';

/** overlap used so unions never meet on coincident faces */
const EPS = 0.02;
/** how far bosses and ribs reach into the side wall, so they fuse with it */
const FUSE = 0.15;
const OUTLINE_SEGMENTS = 160;
const MAGNET_SEGMENTS = 64;
const NOTCH_SEGMENTS = 32;

export interface MeshData {
  positions: Float32Array;
  indices: Uint32Array;
}

export interface BuildStats {
  triangles: number;
  /** mm³ */
  volume: number;
  bbox: { min: Vec3; max: Vec3 };
  genus: number;
  status: string;
}

export interface BuildResult {
  mesh: MeshData;
  stats: BuildStats;
}

/** Tracks wasm objects so every intermediate is freed, even on error (from nameplate-forge). */
class Scope {
  private items: Array<{ delete(): void }> = [];
  add<T extends { delete(): void }>(x: T): T {
    this.items.push(x);
    return x;
  }
  dispose() {
    for (const x of this.items.splice(0)) {
      try {
        x.delete();
      } catch {
        /* already freed */
      }
    }
  }
}

function ring(b: BaseSpec, half: Vec2, corner: number, z: number): Vec3[] {
  return outlinePoints(b.shape, half, corner, OUTLINE_SEGMENTS).map(([x, y]): Vec3 => [x, y, z]);
}

/** Convex frustum between two outlines. */
function frustum(
  wasm: ManifoldToplevel,
  b: BaseSpec,
  z0: number,
  half0: Vec2,
  c0: number,
  z1: number,
  half1: Vec2,
  c1: number,
): Manifold {
  return wasm.Manifold.hull([...ring(b, half0, c0, z0), ...ring(b, half1, c1, z1)]);
}

const grow = (h: Vec2, g: number): Vec2 => [h[0] + g, h[1] + g];

function pocket2D(wasm: ManifoldToplevel, m: Magnet, growBy: number): CrossSection {
  const s = pocketSize(m);
  if (s.kind === 'disc') {
    return wasm.CrossSection.circle(s.r + growBy, MAGNET_SEGMENTS).translate([m.x, m.y]);
  }
  const l = s.l + 2 * growBy;
  const w = s.w + 2 * growBy;
  let cs = wasm.CrossSection.square([l, w], true);
  if (growBy > 0) {
    // rounded outer corners for the boss
    const inner = wasm.CrossSection.square([s.l, s.w], true);
    const rounded = inner.offset(growBy, 'Round', 2, MAGNET_SEGMENTS);
    inner.delete();
    cs.delete();
    cs = rounded;
  }
  const r = cs.rotate(m.rot);
  cs.delete();
  const t = r.translate([m.x, m.y]);
  r.delete();
  return t;
}

/** 2D rib layout for the reinforcement pattern (unclipped; the 3D clip trims it to the cavity). */
function ribs2D(wasm: ManifoldToplevel, d: Design, scope: Scope): CrossSection | null {
  const rf = d.reinforcement;
  if (rf.pattern === 'none') return null;
  const b = d.base;
  const t = rf.thickness;
  const reach = Math.max(b.bottom[0], b.bottom[1]); // longer than any radius
  const parts: CrossSection[] = [];

  if (rf.pattern === 'radial' || rf.pattern === 'ring') {
    const n = Math.max(2, Math.round(rf.count));
    for (let i = 0; i < n; i++) {
      const bar = scope.add(wasm.CrossSection.square([reach, t]).translate([0, -t / 2]));
      parts.push(scope.add(bar.rotate((360 * i) / n + 90)));
    }
  }
  if (rf.pattern === 'ring') {
    const half = innerHalfAt(b, b.floor);
    const k = Math.min(0.95, Math.max(0.15, rf.ringRatio));
    const rh: Vec2 = [half[0] * k, half[1] * k];
    const outer = scope.add(
      new wasm.CrossSection([outlinePoints(b.shape, rh, cornerAt(b, rh), OUTLINE_SEGMENTS)]),
    );
    const inner = scope.add(outer.offset(-t, 'Round', 2, OUTLINE_SEGMENTS));
    parts.push(scope.add(outer.subtract(inner)));
  }
  if (rf.pattern === 'grid') {
    const pitch = Math.max(t + 0.5, rf.pitch);
    const n = Math.ceil(reach / pitch);
    for (let i = -n; i <= n; i++) {
      const o = i * pitch;
      parts.push(scope.add(wasm.CrossSection.square([2 * reach, t], true).translate([0, o])));
      parts.push(scope.add(wasm.CrossSection.square([t, 2 * reach], true).translate([o, 0])));
    }
  }
  return parts.length ? scope.add(wasm.CrossSection.union(parts)) : null;
}

/** Top of the ribs (z). Flush = ground side, which carries the miniature's weight to the table. */
export function ribTop(d: Design): number {
  const b = d.base;
  const rf = d.reinforcement;
  if (rf.heightMode === 'flush') return b.height;
  return Math.min(b.height, b.floor + Math.max(0.2, rf.height));
}

function buildSolid(wasm: ManifoldToplevel, d: Design, scope: Scope): Manifold {
  const b = d.base;
  const H = b.height;
  const floor = Math.min(b.floor, H - 0.2);

  const topHalf = outerHalfAt(b, 0);
  const botHalf = outerHalfAt(b, H);
  const outer = scope.add(
    frustum(wasm, b, 0, topHalf, cornerAt(b, topHalf), H, botHalf, cornerAt(b, botHalf)),
  );

  // the cavity's walls follow the outer slope; extend it past H so the opening is clean
  const inF = innerHalfAt(b, floor);
  const inTop = innerHalfAt(b, H + EPS * 5);
  const cavity = scope.add(
    frustum(
      wasm,
      b,
      floor,
      inF,
      cornerAt(b, inF, b.wall),
      H + EPS * 5,
      inTop,
      cornerAt(b, inTop, b.wall),
    ),
  );
  let solid = scope.add(outer.subtract(cavity));

  // clip region for additions: the cavity grown a little into the wall, ending exactly at H
  const cF = grow(innerHalfAt(b, floor - EPS), FUSE);
  const cH = grow(innerHalfAt(b, H), FUSE);
  const clip = scope.add(
    frustum(wasm, b, floor - EPS, cF, cornerAt(b, cF, b.wall), H, cH, cornerAt(b, cH, b.wall)),
  );

  const adds: Manifold[] = [];
  const rib = ribs2D(wasm, d, scope);
  if (rib) {
    const top = ribTop(d);
    const z0 = floor - EPS;
    adds.push(scope.add(scope.add(rib.extrude(top - z0)).translate([0, 0, z0])));
  }
  if (d.magnets.length) {
    const bosses = d.magnets.map((m) => scope.add(pocket2D(wasm, m, d.mount.bossWall)));
    const z0 = floor - EPS;
    const boss2D = scope.add(wasm.CrossSection.union(bosses));
    adds.push(scope.add(scope.add(boss2D.extrude(H - z0)).translate([0, 0, z0])));
  }
  const notchList = notches(b);
  if (notchList.length) {
    // the notch outline grown by the wall thickness, rounded around the inner corners
    const walls = notchList.map((n) =>
      scope.add(
        scope.add(new wasm.CrossSection([n.poly])).offset(b.wall, 'Round', 2, NOTCH_SEGMENTS),
      ),
    );
    const z0 = floor - EPS;
    const wall2D = scope.add(wasm.CrossSection.union(walls));
    adds.push(scope.add(scope.add(wall2D.extrude(H - z0)).translate([0, 0, z0])));
  }
  if (adds.length) {
    const all = scope.add(wasm.Manifold.union(adds));
    const clipped = scope.add(all.intersect(clip));
    solid = scope.add(solid.add(clipped));
  }

  const cuts = d.magnets.map((m) => {
    const depth = Math.min(pocketDepth(m), H);
    const z0 = H - depth;
    const p2 = scope.add(pocket2D(wasm, m, 0));
    // + EPS*5 above H so the opening is clean
    return scope.add(scope.add(p2.extrude(depth + EPS * 5)).translate([0, 0, z0]));
  });
  for (const n of notchList) {
    const n2 = scope.add(new wasm.CrossSection([n.poly]));
    cuts.push(scope.add(scope.add(n2.extrude(H + EPS * 10)).translate([0, 0, -EPS * 5])));
  }
  const lines = quadrantLineAngles(b);
  if (lines.length && b.legion) {
    const reach = 2 * Math.max(b.bottom[0], b.bottom[1]);
    const depth = Math.min(b.legion.lineDepth, H - 0.2);
    for (const deg of lines) {
      const bar = scope.add(wasm.CrossSection.square([reach, b.legion.lineWidth], true));
      const rot = scope.add(bar.rotate(deg));
      cuts.push(scope.add(scope.add(rot.extrude(depth + EPS * 5)).translate([0, 0, -EPS * 5])));
    }
  }
  if (cuts.length) {
    const all = scope.add(wasm.Manifold.union(cuts));
    solid = scope.add(solid.subtract(all));
  }
  return solid;
}

export function toMesh(solid: Manifold): MeshData {
  const mesh = solid.getMesh();
  const np = mesh.numProp;
  const n = mesh.vertProperties.length / np;
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    positions[i * 3] = mesh.vertProperties[i * np];
    positions[i * 3 + 1] = mesh.vertProperties[i * np + 1];
    positions[i * 3 + 2] = mesh.vertProperties[i * np + 2];
  }
  return { positions, indices: new Uint32Array(mesh.triVerts) };
}

export function buildBase(wasm: ManifoldToplevel, d: Design): BuildResult {
  const scope = new Scope();
  try {
    const solid = buildSolid(wasm, d, scope);
    const box = solid.boundingBox();
    return {
      mesh: toMesh(solid),
      stats: {
        triangles: solid.numTri(),
        volume: solid.volume(),
        bbox: { min: [...box.min] as Vec3, max: [...box.max] as Vec3 },
        genus: solid.genus(),
        status: solid.status(),
      },
    };
  } finally {
    scope.dispose();
  }
}
