import { describe, expect, it } from 'vitest';
import { describeSnap, parseSnaps, serializeSnaps } from './snaps';

describe('snaps', () => {
  it('reads nothing as an empty list', () => {
    expect(parseSnaps(null)).toEqual([]);
    expect(parseSnaps('not json')).toEqual([]);
    expect(parseSnaps('{}')).toEqual([]);
  });

  it('round-trips and drops malformed entries', () => {
    const good = { id: 's1', photoUri: 'file:///a.jpg', meal: 'lunch' as const, takenAt: 1 };
    const raw = JSON.stringify([good, { id: 's2', photoUri: 'x', meal: 'brunch', takenAt: 1 }, { id: 3 }]);
    expect(parseSnaps(raw)).toEqual([good]);
    expect(parseSnaps(serializeSnaps([good]))).toEqual([good]);
  });

  it('says which meal and when', () => {
    const now = new Date(2026, 11, 25, 14, 0);
    const s = { id: 's', photoUri: 'x', meal: 'lunch' as const, takenAt: new Date(2026, 11, 25, 12, 40).getTime() };
    expect(describeSnap(s, now)).toMatch(/^Lunch · .*today$/);
  });
});
