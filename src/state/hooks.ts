import { useEffect, useMemo } from 'react';
import { readDesignFromFile } from '../export/embed';
import { geometry } from '../geometry/client';
import { validate } from '../geometry/validate';
import { exportFilename } from './schema';
import { useStore } from './store';
import { encodeDesign } from './url';

const BUILD_DEBOUNCE_MS = 50;
const URL_DEBOUNCE_MS = 400;

/**
 * Rebuilds the mesh in the worker whenever the design changes. Debounced, and only the newest
 * request is applied, so fast edits never show an old result. Also keeps the share URL current.
 */
export function useBuildLoop() {
  const design = useStore((s) => s.design);
  const setBuild = useStore((s) => s.setBuild);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      setBuild({ busy: true });
      geometry()
        .build(design)
        .then((result) => {
          if (!cancelled) setBuild({ busy: false, result, error: null });
        })
        .catch((e: unknown) => {
          if (!cancelled)
            setBuild({ busy: false, error: e instanceof Error ? e.message : String(e) });
        });
    }, BUILD_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [design, setBuild]);

  useEffect(() => {
    const t = setTimeout(() => {
      history.replaceState(null, '', `#${encodeDesign(design)}`);
    }, URL_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [design]);
}

export function useIssues() {
  const design = useStore((s) => s.design);
  return useMemo(() => validate(design), [design]);
}

export async function downloadDesign(format: 'stl' | '3mf'): Promise<void> {
  const design = useStore.getState().design;
  const name = exportFilename(design, format);
  const bytes = await geometry().export(design, format, name.replace(/\.\w+$/, ''));
  const blob = new Blob([bytes], {
    type: format === 'stl' ? 'model/stl' : 'model/3mf',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const NOT_FROM_APP =
  'This file has no saved design. Only STL / 3MF files downloaded from this app can be opened.';

/** Open an STL / 3MF exported by this app and continue editing it. Throws a readable error. */
export async function openDesignFile(file: File): Promise<void> {
  if (!/\.(stl|3mf)$/i.test(file.name)) throw new Error('Pick an .stl or .3mf file.');
  const design = readDesignFromFile(await file.arrayBuffer());
  if (!design) throw new Error(NOT_FROM_APP);
  useStore.getState().load(design);
}
