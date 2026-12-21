import { describe, expect, it } from 'vitest';
import {
  defaultDesign,
  exportFilename,
  makeMagnet,
  parseMagnetSize,
  DEFAULT_MOUNT,
} from '../../state/schema';
import { clampPosition, fitsAt, validate } from '../validate';

describe('parseMagnetSize', () => {
  it.each([
    ['5x2', { kind: 'disc', d: 5, h: 2 }],
    ['5.0x2.0mm', { kind: 'disc', d: 5, h: 2 }],
    [' 10 × 3 ', { kind: 'disc', d: 10, h: 3 }],
    ['6,5x2', { kind: 'disc', d: 6.5, h: 2 }],
    ['10x5x2', { kind: 'block', l: 10, w: 5, h: 2 }],
  ])('%s', (text, want) => {
    expect(parseMagnetSize(text)).toEqual(want);
  });
  it.each(['', '5', 'abc', '5x0', '1x2x3x4'])('rejects %j', (text) => {
    expect(parseMagnetSize(text)).toBeNull();
  });
});

describe('validation', () => {
  it('the default design has no errors', () => {
    expect(validate(defaultDesign()).filter((i) => i.level === 'error')).toEqual([]);
  });

  it('flags a magnet outside the valid area and clamps it back inside', () => {
    const d = defaultDesign();
    const m = d.magnets[0];
    m.x = 14;
    const issues = validate(d);
    expect(issues.some((i) => i.level === 'error' && i.magnetId === m.id)).toBe(true);
    const c = clampPosition(d, m, 14, 0)!;
    expect(c[0]).toBeGreaterThan(8);
    expect(c[0]).toBeLessThan(14);
    expect(c[1]).toBeCloseTo(0);
    expect(fitsAt(d, m, c[0], c[1])).toBe(true);
  });

  it('flags a magnet too tall for the base', () => {
    const d = defaultDesign();
    d.magnets[0].h = 4;
    expect(validate(d).some((i) => i.level === 'error' && /too tall/.test(i.message))).toBe(true);
  });

  it('flags overlapping magnets', () => {
    const d = defaultDesign();
    d.magnets.push(makeMagnet({ kind: 'disc', d: 5, h: 2 }, DEFAULT_MOUNT, 2, [2, 0]));
    expect(validate(d).some((i) => /overlap/.test(i.message))).toBe(true);
  });

  it('flags a magnet too big for the base', () => {
    const d = defaultDesign();
    d.magnets[0].d = 40;
    expect(clampPosition(d, d.magnets[0], 1, 1)).toBeNull();
    expect(validate(d).some((i) => /too big/.test(i.message))).toBe(true);
  });

  it('builds a readable filename', () => {
    const d = defaultDesign();
    d.magnets.push(makeMagnet({ kind: 'disc', d: 5, h: 2 }, DEFAULT_MOUNT, 2, [6, 0]));
    expect(exportFilename(d, 'stl')).toBe('base-32mm-2x5x2.stl');
  });
});
