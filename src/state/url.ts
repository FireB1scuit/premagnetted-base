/**
 * Share links: the design is stored compressed in the URL hash (#d=...), so a link rebuilds the
 * exact same base. Nothing is sent to a server.
 */
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { normalizeDesign, type Design } from './schema';

const KEY = 'd=';

export function encodeDesign(d: Design): string {
  return KEY + compressToEncodedURIComponent(JSON.stringify(d));
}

export function decodeDesign(hash: string): Design | null {
  const h = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!h.startsWith(KEY)) return null;
  try {
    const json = decompressFromEncodedURIComponent(h.slice(KEY.length));
    return json ? normalizeDesign(JSON.parse(json)) : null;
  } catch {
    return null;
  }
}
