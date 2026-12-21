import { describe, expect, it } from 'vitest';
import { validate } from '../../geometry/validate';
import { defaultDesign, makeMagnet, DEFAULT_MOUNT } from '../schema';
import { freeSpot, useStore } from '../store';

describe('placing new magnets', () => {
  it('puts a new magnet in a free spot that fits, away from the centre magnet', () => {
    const d = defaultDesign();
    const m = makeMagnet({ kind: 'disc', d: 5, h: 2 }, DEFAULT_MOUNT, 2);
    [m.x, m.y] = freeSpot(d, m);
    d.magnets.push(m);
    expect(Math.hypot(m.x, m.y)).toBeGreaterThan(5);
    expect(validate(d).filter((i) => i.level !== 'info')).toEqual([]);
  });

  it('still places a magnet inside the base when there is no free room', () => {
    const d = defaultDesign();
    const m = makeMagnet({ kind: 'disc', d: 10, h: 2 }, DEFAULT_MOUNT, 2);
    [m.x, m.y] = freeSpot(d, m);
    d.magnets.push(m);
    const issues = validate(d);
    expect(issues.some((i) => /edge|too big/.test(i.message))).toBe(false);
  });

  it('adds, duplicates and removes magnets through the store', () => {
    const s = useStore.getState();
    s.addMagnet({ kind: 'disc', d: 3, h: 2 });
    const added = useStore.getState().design.magnets.at(-1)!;
    expect(useStore.getState().selectedId).toBe(added.id);
    useStore.getState().duplicateMagnet(added.id);
    expect(useStore.getState().design.magnets).toHaveLength(3);
    useStore.getState().removeMagnet(added.id);
    expect(useStore.getState().design.magnets).toHaveLength(2);
    expect(useStore.getState().selectedId).not.toBe(added.id);
  });
});
