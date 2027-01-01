/**
 * Embedding the design in exported files, so a downloaded STL / 3MF can be opened again in the app
 * and edited further.
 *
 * - 3MF: the design JSON is stored as an extra part in the zip (`Metadata/premagnetted-base.json`).
 *   Slicers ignore parts they don't know.
 * - STL: the design is compressed and written one byte per triangle into the "attribute byte count"
 *   field (low byte, high byte always 0, so no viewer treats it as a colour). The 80-byte header
 *   records the payload length and a checksum. The file stays a normal binary STL of the exact same
 *   size, so every slicer still reads it.
 */
import { compressToUint8Array, decompressFromUint8Array } from 'lz-string';
import { strFromU8, unzipSync } from 'fflate';
import { normalizeDesign, type Design } from '../state/schema';

export const THREEMF_DESIGN_PATH = 'Metadata/premagnetted-base.json';

const STL_TAG = 'PMB1';

/** Compressed design bytes for the STL attribute field. */
export function designPayload(d: Design): Uint8Array {
  return compressToUint8Array(JSON.stringify(d));
}

export function checksum(bytes: Uint8Array): number {
  // Fletcher-16: cheap, and good enough to tell our payload from random attribute bytes
  let a = 0;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 255;
    b = (b + a) % 255;
  }
  return (b << 8) | a;
}

/** Header marker for an STL carrying `payload`. Must fit in the 80-byte header. */
export function stlPayloadTag(payload: Uint8Array): string {
  return `${STL_TAG} len=${payload.length} sum=${checksum(payload).toString(16)}`;
}

function parseJsonDesign(json: string | null): Design | null {
  if (!json) return null;
  try {
    return normalizeDesign(JSON.parse(json));
  } catch {
    return null;
  }
}

/** Read the design back from a binary STL exported by this app. */
export function readDesignFromStl(buffer: ArrayBuffer): Design | null {
  if (buffer.byteLength < 84) return null;
  const view = new DataView(buffer);
  let header = '';
  for (let i = 0; i < 80; i++) header += String.fromCharCode(view.getUint8(i));
  const m = /PMB1 len=(\d+) sum=([0-9a-f]+)/.exec(header);
  if (!m) return null;
  const len = Number(m[1]);
  const triangles = view.getUint32(80, true);
  if (len > triangles || buffer.byteLength < 84 + triangles * 50) return null;
  const payload = new Uint8Array(len);
  for (let t = 0; t < len; t++) payload[t] = view.getUint8(84 + t * 50 + 48);
  if (checksum(payload).toString(16) !== m[2]) return null;
  try {
    return parseJsonDesign(decompressFromUint8Array(payload));
  } catch {
    return null;
  }
}

/** Read the design back from a 3MF exported by this app. */
export function readDesignFrom3mf(bytes: Uint8Array): Design | null {
  try {
    const files = unzipSync(bytes, { filter: (f) => f.name === THREEMF_DESIGN_PATH });
    const entry = files[THREEMF_DESIGN_PATH];
    return entry ? parseJsonDesign(strFromU8(entry)) : null;
  } catch {
    return null;
  }
}

/** Detect the format (zip = 3MF, otherwise STL) and read the embedded design. */
export function readDesignFromFile(buffer: ArrayBuffer): Design | null {
  const bytes = new Uint8Array(buffer);
  const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  return isZip ? readDesignFrom3mf(bytes) : readDesignFromStl(buffer);
}
