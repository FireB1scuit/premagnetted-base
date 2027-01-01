import { create } from 'zustand';
import type { BuildResult } from '../geometry/build';
import { pocketRadius } from '../geometry/outline';
import { fitsAt, MIN_POCKET_GAP } from '../geometry/validate';
import { decodeDesign } from './url';
import { defaultDesign, makeMagnet, type Design, type Magnet } from './schema';

export interface DragState {
  id: string;
  x: number;
  y: number;
}

export interface BuildState {
  busy: boolean;
  result: BuildResult | null;
  error: string | null;
}

export interface UiState {
  /** snap dragged magnets to a 0.5 mm grid */
  snap: boolean;
  /** show the magnets themselves in the pockets */
  showMagnets: boolean;
  wireframe: boolean;
  /** bumps to re-frame the camera */
  cameraNonce: number;
}

interface Store {
  design: Design;
  selectedId: string | null;
  drag: DragState | null;
  build: BuildState;
  ui: UiState;
  /** apply a change to a copy of the design */
  update: (fn: (d: Design) => void) => void;
  updateMagnet: (id: string, patch: Partial<Magnet>) => void;
  addMagnet: (size?: Parameters<typeof makeMagnet>[0]) => void;
  duplicateMagnet: (id: string) => void;
  removeMagnet: (id: string) => void;
  select: (id: string | null) => void;
  setDrag: (d: DragState | null) => void;
  setBuild: (b: Partial<BuildState>) => void;
  setUi: (u: Partial<UiState>) => void;
  reset: () => void;
  /** replace the whole design (e.g. opened from an exported file) */
  load: (d: Design) => void;
}

function initialDesign(): Design {
  if (typeof location !== 'undefined') {
    const fromUrl = decodeDesign(location.hash);
    if (fromUrl) return fromUrl;
  }
  return defaultDesign();
}

/**
 * Spot for a new magnet: the free position closest to the centre (on a 0.5 mm grid) where the
 * pocket fits and keeps clear of the other magnets. If the base is full, the spot that overlaps
 * least, so the overlap warning tells the user to move something.
 */
export function freeSpot(d: Design, m: Magnet): [number, number] {
  const r = pocketRadius(m);
  const gap = d.mount.bossWall * 2 + MIN_POCKET_GAP;
  const clearance = (x: number, y: number) =>
    Math.min(Infinity, ...d.magnets.map((o) => Math.hypot(o.x - x, o.y - y) - pocketRadius(o) - r));
  const half = Math.max(d.base.bottom[0], d.base.bottom[1]) / 2;
  const step = Math.max(0.5, Math.ceil(half / 40) / 2);
  let best: [number, number] = [0, 0];
  let bestScore = -Infinity;
  for (let gx = -half; gx <= half; gx += step) {
    for (let gy = -half; gy <= half; gy += step) {
      const x = Math.round(gx * 2) / 2;
      const y = Math.round(gy * 2) / 2;
      if (!fitsAt(d, m, x, y)) continue;
      const c = clearance(x, y);
      // free spots first (closest to centre wins), then the least-overlapping one
      const score = c >= gap ? 1e6 - Math.hypot(x, y) : c;
      if (score > bestScore) {
        bestScore = score;
        best = [x, y];
      }
    }
  }
  return best;
}

export const useStore = create<Store>((set, get) => {
  const design = initialDesign();
  return {
    design,
    selectedId: design.magnets[0]?.id ?? null,
    drag: null,
    build: { busy: false, result: null, error: null },
    ui: { snap: true, showMagnets: false, wireframe: false, cameraNonce: 0 },

    update: (fn) => {
      const d = structuredClone(get().design);
      fn(d);
      set({ design: d });
    },
    updateMagnet: (id, patch) =>
      get().update((d) => {
        const m = d.magnets.find((x) => x.id === id);
        if (m) Object.assign(m, patch);
      }),
    addMagnet: (size = { kind: 'disc', d: 5, h: 2 }) => {
      const d = get().design;
      const used = new Set(d.magnets.map((m) => m.name));
      let n = d.magnets.length + 1;
      while (used.has(`Magnet ${n}`)) n++;
      const m = makeMagnet(size, d.mount, n);
      [m.x, m.y] = freeSpot(d, m);
      get().update((x) => x.magnets.push(m));
      set({ selectedId: m.id });
    },
    duplicateMagnet: (id) => {
      const d = get().design;
      const src = d.magnets.find((m) => m.id === id);
      if (!src) return;
      const m = {
        ...makeMagnet({ kind: src.kind, d: src.d, l: src.l, w: src.w, h: src.h }, d.mount, 0),
      };
      Object.assign(m, { ...src, id: m.id, name: `${src.name} copy` });
      [m.x, m.y] = freeSpot(d, m);
      get().update((x) => x.magnets.push(m));
      set({ selectedId: m.id });
    },
    removeMagnet: (id) => {
      get().update((d) => {
        d.magnets = d.magnets.filter((m) => m.id !== id);
      });
      if (get().selectedId === id) set({ selectedId: null });
    },
    select: (id) => set({ selectedId: id }),
    setDrag: (drag) => set({ drag }),
    setBuild: (b) => set({ build: { ...get().build, ...b } }),
    setUi: (u) => set({ ui: { ...get().ui, ...u } }),
    reset: () => get().load(defaultDesign()),
    load: (d) => {
      set({
        design: d,
        selectedId: d.magnets[0]?.id ?? null,
        ui: { ...get().ui, cameraNonce: get().ui.cameraNonce + 1 },
      });
    },
  };
});
