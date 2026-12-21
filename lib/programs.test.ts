import { describe, expect, it } from 'vitest';
import {
  PROGRAMS,
  baseTrainingMax,
  estimateTrainingMax,
  lighterSuggestion,
  mondayOf,
  parseProgramState,
  programSuggestion,
  programWeek,
  trainingMaxFor,
  waveLifts,
  waveSuggestion,
  type ProgramContext,
  type ProgramState,
} from './programs';
import type { LastPerformance } from './set-prefill';

const perf = (weight: number | null, reps: number[], unit = 'lb'): LastPerformance => ({
  performedAt: new Date('2026-12-01T10:00:00'),
  sets: reps.map((r) => ({ weight, reps: r, weightUnit: unit })) as LastPerformance['sets'],
});

describe('templates', () => {
  it('has the four programmes, each on distinct weekdays', () => {
    expect(PROGRAMS.map((p) => p.id)).toEqual(['ppl', 'upper-lower', '531', 'full-body-3']);
    for (const p of PROGRAMS) {
      const days = p.days.map((d) => d.weekday);
      expect(new Set(days).size).toBe(days.length);
      expect(days.every((d) => d >= 0 && d <= 6)).toBe(true);
    }
  });
  it('runs waves only in 5/3/1', () => {
    expect(waveLifts(PROGRAMS.find((p) => p.id === '531')!)).toHaveLength(4);
    expect(waveLifts(PROGRAMS.find((p) => p.id === 'ppl')!)).toEqual([]);
  });
});

describe('weeks and deloads', () => {
  const state = { startDay: '2026-11-30', deloadEvery: 4 };
  it('starts week 1 on the Monday on or before today', () => {
    expect(mondayOf(new Date('2026-12-03T12:00:00'))).toBe('2026-11-30');
    expect(mondayOf(new Date('2026-11-30T00:30:00'))).toBe('2026-11-30');
    expect(mondayOf(new Date('2026-12-06T23:00:00'))).toBe('2026-11-30');
  });
  it('makes every 4th week a deload', () => {
    expect(programWeek(state, new Date('2026-12-02T09:00:00'))).toEqual({ week: 1, cycle: 1, weekInCycle: 1, deload: false });
    expect(programWeek(state, new Date('2026-12-21T09:00:00')).deload).toBe(true);
    expect(programWeek(state, new Date('2026-12-28T09:00:00'))).toEqual({ week: 5, cycle: 2, weekInCycle: 1, deload: false });
  });
  it('counts weeks by calendar day across a clock change', () => {
    // North America falls back on 2026-11-01, New Zealand springs forward on 2026-09-27.
    expect(programWeek({ startDay: '2026-10-26', deloadEvery: 4 }, new Date(2026, 10, 2, 0, 30)).week).toBe(2);
    expect(programWeek({ startDay: '2026-10-26', deloadEvery: 4 }, new Date(2026, 10, 1, 23, 30)).week).toBe(1);
    expect(programWeek({ startDay: '2026-09-21', deloadEvery: 4 }, new Date(2026, 8, 28, 0, 30)).week).toBe(2);
    expect(programWeek({ startDay: '2026-03-02', deloadEvery: 4 }, new Date(2026, 2, 9, 0, 0)).week).toBe(2);
    // New Zealand falls back on 2026-04-05.
    expect(programWeek({ startDay: '2026-03-30', deloadEvery: 4 }, new Date(2026, 3, 6, 0, 30)).week).toBe(2);
    expect(programWeek({ startDay: '2026-03-30', deloadEvery: 4 }, new Date(2026, 3, 5, 23, 30)).week).toBe(1);
  });
  it('honours a longer interval', () => {
    expect(programWeek({ ...state, deloadEvery: 6 }, new Date('2026-12-21T09:00:00')).deload).toBe(false);
    expect(programWeek({ ...state, deloadEvery: 6 }, new Date('2027-01-04T09:00:00')).deload).toBe(true);
  });
});

describe('editing a training max', () => {
  it('inverts the per-cycle increase so what you see is what you edit', () => {
    expect(baseTrainingMax(220, 'Barbell_Squat', 3, 'lb')).toBe(200);
    expect(trainingMaxFor({ weight: baseTrainingMax(107.5, 'Standing_Military_Press', 2, 'kg')!, unit: 'kg' }, 'Standing_Military_Press', 2)).toBe(107.5);
    expect(baseTrainingMax(150, 'Barbell_Squat', 1, 'lb')).toBe(150);
    expect(baseTrainingMax(10, 'Barbell_Squat', 2, 'lb')).toBeNull();
  });
});

describe('5/3/1', () => {
  it('raises the training max each cycle, more for lower body', () => {
    expect(trainingMaxFor({ weight: 200, unit: 'lb' }, 'Barbell_Squat', 3)).toBe(220);
    expect(trainingMaxFor({ weight: 100, unit: 'lb' }, 'Standing_Military_Press', 3)).toBe(110);
    expect(trainingMaxFor({ weight: 100, unit: 'kg' }, 'Barbell_Deadlift', 2)).toBe(105);
  });
  it('prescribes the wave, rounded to plates', () => {
    const s = waveSuggestion({
      base: { weight: 200, unit: 'lb' },
      exerciseId: 'Barbell_Bench_Press_-_Medium_Grip',
      equipment: 'barbell',
      week: { week: 3, cycle: 1, weekInCycle: 3, deload: false },
    });
    expect(s.kind).toBe('plan');
    if (s.kind !== 'plan') return;
    expect(s.sets).toEqual([
      { weight: 150, reps: 5 },
      { weight: 170, reps: 3 },
      { weight: 190, reps: 1 },
    ]);
    expect(s.label).toBe('5/3/1');
  });
  it('estimates a training max from history, or says nothing', () => {
    expect(estimateTrainingMax([perf(200, [5, 5, 5])], 'barbell')).toEqual({ weight: 210, unit: 'lb' });
    expect(estimateTrainingMax([perf(null, [10])], null)).toBeNull();
    expect(estimateTrainingMax([], null)).toBeNull();
  });
});

describe('lighter sessions', () => {
  it('drops to about 90% of last time', () => {
    const s = lighterSuggestion({ history: [perf(200, [8, 8, 8])], equipment: 'barbell', why: 'Deload week (week 4)' });
    expect(s).toMatchObject({ kind: 'deload', weight: 180, unit: 'lb' });
    expect(s && 'reason' in s ? s.reason : '').toMatch(/^Deload week \(week 4\): 180 lb/);
  });
  it('has nothing to say without history', () => {
    expect(lighterSuggestion({ history: [], equipment: null, why: 'x' })).toBeNull();
  });
});

describe('programSuggestion', () => {
  const state: ProgramState = {
    templateId: '531',
    startDay: '2026-11-30',
    deloadEvery: 4,
    routineIds: ['r-press', 'r-dead', 'r-bench', 'r-squat'],
    trainingMax: { 'Barbell_Bench_Press_-_Medium_Grip': { weight: 200, unit: 'lb' } },
  };
  const base = { kind: 'up' as const, weight: 205, unit: 'lb', reason: 'usual' };
  const ctx = (week: number, light = false): ProgramContext => ({
    state,
    week: { week, cycle: 1, weekInCycle: ((week - 1) % 4) + 1, deload: week % 4 === 0 },
    light,
  });
  const run = (c: ProgramContext, exerciseId: string, routineId: string | null = 'r-bench') =>
    programSuggestion({ ctx: c, routineId, exerciseId, equipment: 'barbell', history: [perf(200, [8, 8])], base });

  it('uses the wave for a main lift with a training max', () => {
    expect(run(ctx(1), 'Barbell_Bench_Press_-_Medium_Grip')?.kind).toBe('plan');
  });
  it('keeps the usual suggestion outside the programme', () => {
    expect(run(ctx(1), 'Barbell_Bench_Press_-_Medium_Grip', 'someone-elses')).toBe(base);
    expect(run({ state: null, week: null, light: false }, 'Face_Pull', null)).toBe(base);
  });
  it('goes lighter on a deload week for assistance work', () => {
    expect(run(ctx(4), 'Face_Pull')).toMatchObject({ kind: 'deload', weight: 180 });
    expect(run(ctx(2), 'Face_Pull')).toBe(base);
  });
  it('a lighter session uses the deload wave for main lifts', () => {
    const s = run(ctx(2, true), 'Barbell_Bench_Press_-_Medium_Grip');
    expect(s?.kind === 'plan' ? s.label : null).toBe('DELOAD');
  });
});

describe('parseProgramState', () => {
  it('rejects junk and unknown programmes', () => {
    expect(parseProgramState(null)).toBeNull();
    expect(parseProgramState('nope')).toBeNull();
    expect(parseProgramState(JSON.stringify({ templateId: 'x', startDay: '2026-11-30', deloadEvery: 4 }))).toBeNull();
  });
  it('round-trips a saved state', () => {
    const v = { templateId: 'ppl', startDay: '2026-11-30', deloadEvery: 5, routineIds: ['a'], trainingMax: {} };
    expect(parseProgramState(JSON.stringify(v))).toEqual(v);
  });
});
