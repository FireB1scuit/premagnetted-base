import { describe, expect, it } from 'vitest';
import { defaultDesign, makeMagnet } from '../../state/schema';
import { designPayload, readDesignFromFile } from '../embed';
import { readBinaryStl, writeBinaryStl } from '../stl';
import { write3mf } from '../threemf';

function design() {
  const d = defaultDesign();
  d.magnets[0].x = 4.5;
  d.magnets.push(makeMagnet({ kind: 'block', l: 10, w: 5, h: 2 }, d.mount, 2, [-6, 1]));
  d.reinforcement.pattern = 'grid';
  d.base.height = 4.2;
  return d;
}

/** a mesh with `n` dummy triangles */
function mesh(n: number) {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const indices = new Uint32Array(n * 3);
  for (let t = 0; t < n; t++) indices.set([0, 1, 2], t * 3);
  return { positions, indices };
}

const toBuffer = (u: Uint8Array) =>
  u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

describe('design embedded in exports', () => {
  it('round-trips through STL and keeps the file a valid binary STL', () => {
    const d = design();
    const { positions, indices } = mesh(4000);
    const buf = writeBinaryStl(positions, indices, designPayload(d));
    expect(buf.byteLength).toBe(84 + 4000 * 50);
    expect(readBinaryStl(buf).triangles).toBe(4000);
    // attribute high byte stays 0 (no colour flag)
    const view = new DataView(buf);
    for (let t = 0; t < 4000; t++) expect(view.getUint8(84 + t * 50 + 49)).toBe(0);
    expect(readDesignFromFile(buf)).toEqual(d);
  });

  it('round-trips through 3MF', () => {
    const d = design();
    const { positions, indices } = mesh(10);
    const bytes = write3mf([{ name: 'b', positions, indices }], 'b', JSON.stringify(d));
    expect(readDesignFromFile(toBuffer(bytes))).toEqual(d);
  });

  it('returns null for files without a design', () => {
    const { positions, indices } = mesh(50);
    expect(readDesignFromFile(writeBinaryStl(positions, indices))).toBeNull();
    expect(readDesignFromFile(toBuffer(write3mf([{ name: 'b', positions, indices }])))).toBeNull();
    expect(readDesignFromFile(new ArrayBuffer(10))).toBeNull();
  });

  it('skips the payload when the mesh is too small and rejects corrupted data', () => {
    const d = design();
    const small = mesh(3);
    expect(
      readDesignFromFile(writeBinaryStl(small.positions, small.indices, designPayload(d))),
    ).toBeNull();
    const big = mesh(4000);
    const buf = writeBinaryStl(big.positions, big.indices, designPayload(d));
    const view = new DataView(buf);
    view.setUint8(84 + 5 * 50 + 48, view.getUint8(84 + 5 * 50 + 48) ^ 0xff);
    expect(readDesignFromFile(buf)).toBeNull();
  });
});
