import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../schema';
import { decodeDesign, encodeDesign } from '../url';

describe('share url', () => {
  it('round-trips a design', () => {
    const d = defaultDesign();
    d.magnets[0].x = 3.5;
    d.reinforcement.pattern = 'grid';
    expect(decodeDesign('#' + encodeDesign(d))).toEqual(d);
  });

  it('ignores junk', () => {
    expect(decodeDesign('#d=notvalid')).toBeNull();
    expect(decodeDesign('')).toBeNull();
  });
});
