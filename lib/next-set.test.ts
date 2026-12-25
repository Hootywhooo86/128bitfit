import { describe, expect, it } from 'vitest';
import type { WorkoutSet } from '@/db/schema';
import { carryDown, describeNext, finishNote, nextSetToLog } from './next-set';

const set = (id: string, weight: number | null, reps: number | null, extra: Partial<WorkoutSet> = {}) =>
  ({ id, weight, reps, distanceM: null, weightUnit: 'lb', completed: false, isWarmup: false, setType: 'normal', ...extra }) as WorkoutSet;

describe('carryDown', () => {
  it('moves the later sets that were copies', () => {
    const out = carryDown([set('1', 135, 8), set('2', 135, 8), set('3', 135, 8)], '1', { weight: 145, weightUnit: 'lb' });
    expect([...out]).toEqual([
      ['2', { weight: 145, weightUnit: 'lb' }],
      ['3', { weight: 145, weightUnit: 'lb' }],
    ]);
  });

  it('leaves a planned wave, ticked, warm-up and drop sets alone', () => {
    const sets = [
      set('1', 135, 5),
      set('2', 155, 3),
      set('3', 135, 5, { completed: true }),
      set('4', 135, 5, { isWarmup: true }),
      set('5', 135, 5, { setType: 'drop' }),
    ];
    expect(carryDown(sets, '1', { weight: 145 }).size).toBe(0);
  });

  it('never changes an earlier set, and a warm-up carries nowhere', () => {
    expect(carryDown([set('1', 135, 8), set('2', 135, 8)], '2', { weight: 145 }).size).toBe(0);
    expect(carryDown([set('1', 45, 8, { isWarmup: true }), set('2', 45, 8)], '1', { weight: 95 }).size).toBe(0);
  });

  it('fills blanks on a first-time exercise but does not overwrite reps', () => {
    expect(carryDown([set('1', null, null), set('2', null, null)], '1', { weight: 50, reps: 10 }).get('2')).toEqual({ weight: 50, reps: 10 });
    expect(carryDown([set('1', 50, 10), set('2', 50, 10)], '1', { reps: 6 }).size).toBe(0);
  });
});

describe('nextSetToLog', () => {
  const ex = (id: string, sets: WorkoutSet[]) => ({ id, track: 'reps' as const, sets });
  it('goes on from the current exercise, then back to skipped ones', () => {
    const done = { completed: true };
    const list = [ex('a', [set('a1', 1, 1)]), ex('b', [set('b1', 1, 1, done)]), ex('c', [set('c1', 1, 1)])];
    expect(nextSetToLog(list, 'b')!.set.id).toBe('c1');
    expect(nextSetToLog([list[0], list[1]], 'b')!.set.id).toBe('a1');
    expect(nextSetToLog([list[1]], 'b')).toBeNull();
  });
  it('offers nothing when the reps are blank', () => {
    expect(nextSetToLog([ex('a', [set('a1', 50, null)])], 'a')).toBeNull();
  });
});

it('says plainly what it will log and what will not count', () => {
  expect(describeNext(set('1', 135, 8), 'lb')).toBe('135 LB × 8');
  expect(describeNext(set('1', null, 12), 'lb')).toBe('12 REPS');
  expect(finishNote([set('1', 1, 1), set('2', 1, 1, { completed: true })])).toBe('1 set is not ticked and will not count.');
});
