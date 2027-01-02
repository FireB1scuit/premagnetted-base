import Module from 'manifold-3d';
import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_PRESETS } from '../../data/bases';
import { writeBinaryStl, readBinaryStl } from '../../export/stl';
import {
  baseFromPreset,
  defaultDesign,
  makeMagnet,
  DEFAULT_MOUNT,
  type Design,
} from '../../state/schema';
import { buildBase } from '../build';
import { distToSegment, notches, pointInPolygon } from '../outline';

let wasm: ManifoldToplevel;

beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const variant = (patch: (d: Design) => void): Design => {
  const d = defaultDesign();
  patch(d);
  return d;
};

const plain = (): Design =>
  variant((d) => {
    d.magnets = [];
    d.reinforcement.pattern = 'none';
  });

describe('hollow shell', () => {
  it('is a valid manifold and is lighter than a solid base', () => {
    const r = buildBase(wasm, plain());
    expect(r.stats.status).toBe('NoError');
    expect(r.stats.genus).toBe(0);
    const b = plain().base;
    // a solid frustum of the same size
    const solid = (Math.PI * b.height * (16 ** 2 + 16 * 14.3 + 14.3 ** 2)) / 3;
    expect(r.stats.volume).toBeGreaterThan(0.2 * solid);
    expect(r.stats.volume).toBeLessThan(0.7 * solid);
  });

  it('keeps the same outside size whatever the floor and wall thickness', () => {
    const boxes = [
      [0.8, 0.8],
      [1.2, 1.2],
      [2.5, 2.0],
    ].map(
      ([floor, wall]) =>
        buildBase(
          wasm,
          variant((d) => {
            d.base.floor = floor;
            d.base.wall = wall;
          }),
        ).stats.bbox,
    );
    for (const bb of boxes) {
      expect(bb.min[0]).toBeCloseTo(boxes[0].min[0], 2);
      expect(bb.max[0]).toBeCloseTo(boxes[0].max[0], 2);
      expect(bb.max[1]).toBeCloseTo(boxes[0].max[1], 2);
      expect(bb.min[2]).toBeCloseTo(0, 3);
      expect(bb.max[2]).toBeCloseTo(defaultDesign().base.height, 3);
    }
    expect(boxes[0].max[0]).toBeCloseTo(16, 1);
  });

  it.each(ALL_PRESETS.map((p) => p.id))(
    'preset %s builds a valid mesh with magnet and ribs',
    (id) => {
      const d = variant((x) => {
        x.base = baseFromPreset(id);
      });
      for (const pattern of ['radial', 'ring', 'grid'] as const) {
        d.reinforcement.pattern = pattern;
        const r = buildBase(wasm, d);
        expect(r.stats.status).toBe('NoError');
        expect(r.stats.triangles).toBeGreaterThan(50);
      }
    },
  );
});

describe('magnet pockets', () => {
  it('cuts a pocket that opens flush at the ground side with the right depth', () => {
    const d = variant((x) => {
      x.reinforcement.pattern = 'none';
      x.magnets = [makeMagnet({ kind: 'disc', d: 5, h: 2 }, DEFAULT_MOUNT, 1, [3, -2])];
    });
    const r = buildBase(wasm, d);
    expect(r.stats.status).toBe('NoError');
    const H = d.base.height;
    const depth = 2 + DEFAULT_MOUNT.depthTol;
    const rp = (5 + DEFAULT_MOUNT.fitTol) / 2;
    const p = r.mesh.positions;
    // vertices on the pocket floor (z = H - depth) lie on the pocket circle
    let floorVerts = 0;
    let rimVerts = 0;
    for (let i = 0; i < p.length; i += 3) {
      const dist = Math.hypot(p[i] - 3, p[i + 1] + 2);
      if (Math.abs(p[i + 2] - (H - depth)) < 1e-3 && Math.abs(dist - rp) < 1e-2) floorVerts++;
      if (Math.abs(p[i + 2] - H) < 1e-3 && Math.abs(dist - rp) < 1e-2) rimVerts++;
    }
    expect(floorVerts).toBeGreaterThanOrEqual(32);
    expect(rimVerts).toBeGreaterThanOrEqual(32);
  });

  it('adds material for each boss (and ribs), and pockets cut it away again', () => {
    const none = buildBase(wasm, plain()).stats.volume;
    const withMag = buildBase(
      wasm,
      variant((x) => {
        x.reinforcement.pattern = 'none';
        x.magnets = [makeMagnet({ kind: 'disc', d: 5, h: 2 }, DEFAULT_MOUNT, 1)];
      }),
    ).stats.volume;
    expect(withMag).toBeGreaterThan(none);
    const ribs = buildBase(
      wasm,
      variant((x) => {
        x.magnets = [];
      }),
    ).stats.volume;
    expect(ribs).toBeGreaterThan(none);
  });

  it('supports several magnets of different sizes, including blocks', () => {
    const d = variant((x) => {
      x.base = baseFromPreset('r50');
      x.magnets = [
        makeMagnet({ kind: 'disc', d: 10, h: 2 }, DEFAULT_MOUNT, 1, [0, 0]),
        makeMagnet({ kind: 'disc', d: 3, h: 2 }, DEFAULT_MOUNT, 2, [14, 0]),
        {
          ...makeMagnet({ kind: 'block', l: 10, w: 5, h: 2 }, DEFAULT_MOUNT, 3, [-12, 6]),
          rot: 30,
        },
      ];
    });
    const r = buildBase(wasm, d);
    expect(r.stats.status).toBe('NoError');
  });

  it('round-trips through the STL writer', () => {
    const r = buildBase(wasm, defaultDesign());
    const stl = writeBinaryStl(r.mesh.positions, r.mesh.indices);
    expect(readBinaryStl(stl).triangles).toBe(r.stats.triangles);
  });
});

describe('Star Wars: Legion bases', () => {
  const legion = (id: string, patch?: (d: Design) => void): Design =>
    variant((x) => {
      x.base = baseFromPreset(id);
      x.magnets = [];
      x.reinforcement.pattern = 'none';
      patch?.(x);
    });

  it('cuts notches and quadrant lines, and stays a valid manifold', () => {
    const full = buildBase(wasm, legion('l100'));
    const bare = buildBase(
      wasm,
      legion('l100', (x) => {
        x.base.legion = { ...x.base.legion!, notches: 0, lines: false };
      }),
    );
    expect(full.stats.status).toBe('NoError');
    expect(bare.stats.status).toBe('NoError');
    expect(full.stats.volume).toBeLessThan(bare.stats.volume - 10);
    // outside size unchanged
    expect(full.stats.bbox.max[0]).toBeCloseTo(50, 1);
  });

  it('cuts the measured notch: 15.5 mm wide, 6 mm deep at the sides, 3 mm in the middle', () => {
    const d = legion('l100');
    const l = d.base.legion!;
    expect([l.notchWidth, l.notchDepth, l.notchCenterDepth]).toEqual([15.5, 6, 3]);
    const p = buildBase(wasm, d).mesh.positions;
    const R = d.base.bottom[1] / 2;
    const hw = l.notchWidth / 2;
    const sideY = Math.sqrt(R * R - hw * hw) - l.notchDepth; // inner corners of the front notch
    const midY = R - l.notchCenterDepth; // tip of the bulge
    const poly = notches(d.base).find((n) => n.poly.some(([, y]) => y > R))!.poly;
    let inside = 0;
    let corners = 0;
    let tip = 0;
    for (let i = 0; i < p.length; i += 3) {
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
      // open: nothing inside the notch outline (0.2 mm clear of its edges) within the base
      if (
        Math.hypot(x, y) < d.base.top[0] / 2 - 0.2 &&
        pointInPolygon([x, y], poly) &&
        poly.every((q, k) => distToSegment([x, y], q, poly[(k + 1) % poly.length]) > 0.2)
      )
        inside++;
      if (Math.abs(Math.abs(x) - hw) < 0.01 && Math.abs(y - sideY) < 0.01 && z < 0.1) corners++;
      if (Math.abs(x) < 0.01 && Math.abs(y - midY) < 0.01 && z < 0.1) tip++;
    }
    expect(inside).toBe(0);
    expect(corners).toBe(2);
    expect(tip).toBe(1);
  });

  it('engraves the quadrant lines into the top face', () => {
    const d = legion('l70');
    const p = buildBase(wasm, d).mesh.positions;
    const depth = d.base.legion!.lineDepth;
    let groove = 0;
    for (let i = 0; i < p.length; i += 3) {
      const onDiag = Math.abs(Math.abs(p[i]) - Math.abs(p[i + 1])) < 1;
      if (onDiag && Math.abs(p[i + 2] - depth) < 1e-3) groove++;
    }
    expect(groove).toBeGreaterThanOrEqual(4);
  });

  it('builds the 4-notch and pill bases', () => {
    for (const id of ['l150', 'l100x175']) {
      const r = buildBase(wasm, legion(id));
      expect(r.stats.status).toBe('NoError');
    }
    const pill = buildBase(wasm, legion('l100x175')).stats.bbox;
    expect(pill.max[0] - pill.min[0]).toBeCloseTo(175, 0);
    expect(pill.max[1] - pill.min[1]).toBeCloseTo(100, 0);
  });
});
