import { describe, expect, it } from 'vitest';
import { suggestNext, weightStep } from './progression';
import type { LastPerformance } from './set-prefill';

const session = (weight: number | null, reps: number[], unit = 'lb'): LastPerformance => ({
  performedAt: new Date(2026, 11, 1),
  sets: reps.map((r) => ({ weight, reps: r, weightUnit: unit, distanceM: null })),
});

describe('suggestNext', () => {
  it('goes up a step when every set hit the target', () => {
    const s = suggestNext({ history: [session(185, [8, 8, 8])], targetReps: 8 });
    expect(s).toMatchObject({ kind: 'up', weight: 190, unit: 'lb' });
    expect(s && s.reason).toBe('You hit 3×8 at 185 last time.');
  });

  it('holds when a set fell short', () => {
    expect(suggestNext({ history: [session(185, [8, 8, 6])], targetReps: 8 })).toMatchObject({ kind: 'hold', weight: 185 });
  });

  it('uses the first set as the target when there is no routine target', () => {
    expect(suggestNext({ history: [session(100, [10, 10, 10], 'kg')] })).toMatchObject({ kind: 'up', weight: 102.5, unit: 'kg' });
    expect(suggestNext({ history: [session(100, [10, 9, 8], 'kg')] })).toMatchObject({ kind: 'hold' });
  });

  it('suggests a deload after three stuck sessions', () => {
    const s = suggestNext({
      history: [session(225, [5, 5, 3]), session(225, [5, 4, 4]), session(225, [5, 5, 4])],
      targetReps: 5,
    });
    expect(s).toMatchObject({ kind: 'deload', weight: 205 });
  });

  it('does not call it a stall while reps are climbing', () => {
    const s = suggestNext({
      history: [session(225, [5, 5, 4]), session(225, [5, 4, 4]), session(225, [5, 3, 3])],
      targetReps: 5,
    });
    expect(s).toMatchObject({ kind: 'hold' });
  });

  it('adds a rep for bodyweight work', () => {
    expect(suggestNext({ history: [session(null, [12, 12, 12])] })).toMatchObject({ kind: 'reps', reps: 13 });
    expect(suggestNext({ history: [session(null, [12, 10])] })).toBeNull();
  });

  it('says nothing with no history', () => {
    expect(suggestNext({ history: [] })).toBeNull();
  });

  it('steps by unit and equipment', () => {
    expect(weightStep('lb', 'dumbbell')).toBe(5);
    expect(weightStep('kg', 'barbell')).toBe(2.5);
    expect(weightStep('kg', 'dumbbell')).toBe(2);
  });
});
