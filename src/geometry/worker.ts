/// <reference lib="webworker" />
/**
 * Geometry Web Worker, exposed through Comlink (pattern from nameplate-forge).
 * Loads the manifold wasm once, then builds and exports bases.
 */
import * as Comlink from 'comlink';
import Module from 'manifold-3d';
import type { ManifoldToplevel } from 'manifold-3d';
// Vite emits the .wasm as an asset and gives us its final URL (works in dev and in the build).
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { designPayload } from '../export/embed';
import { writeBinaryStl } from '../export/stl';
import { write3mf } from '../export/threemf';
import type { Design } from '../state/schema';
import { buildBase, type BuildResult } from './build';

let wasmPromise: Promise<ManifoldToplevel> | null = null;
function getWasm(): Promise<ManifoldToplevel> {
  wasmPromise ??= Module({ locateFile: () => wasmUrl }).then((m) => {
    m.setup();
    return m;
  });
  return wasmPromise;
}

const api = {
  async build(design: Design): Promise<BuildResult> {
    const wasm = await getWasm();
    const r = buildBase(wasm, design);
    return Comlink.transfer(r, [r.mesh.positions.buffer, r.mesh.indices.buffer]);
  },

  async export(design: Design, format: 'stl' | '3mf', title: string): Promise<ArrayBuffer> {
    const wasm = await getWasm();
    const { mesh } = buildBase(wasm, design);
    let out: ArrayBuffer;
    if (format === 'stl') {
      out = writeBinaryStl(mesh.positions, mesh.indices, designPayload(design));
    } else {
      const bytes = write3mf(
        [{ name: title, ...mesh, color: '#9AA0A6' }],
        title,
        JSON.stringify(design),
      );
      out = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
    }
    return Comlink.transfer(out, [out]);
  },
};

export type GeometryApi = typeof api;

Comlink.expose(api);
