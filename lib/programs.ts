/**
 * Training programmes: ready-made weeks that become ordinary routines on the
 * schedule, with deload weeks and 5/3/1 waves on top of the usual next-weight
 * suggestion.
 *
 * A programme only suggests. Pre-fill from last time still happens exactly as
 * before; the programme changes the line under the exercise (and its USE
 * button), never the logging flow.
 *
 * Pure.
 */
import { topWeight, weightStep, type Suggestion } from './progression';
import type { LastPerformance } from './set-prefill';

export type ProgramExercise = {
  exerciseId: string;
  sets: number;
  reps: number;
  /** A 5/3/1 main lift: sets and weights come from the wave. */
  wave?: boolean;
};

export type ProgramDay = {
  name: string;
  /** Monday 0 … Sunday 6. */
  weekday: number;
  exercises: ProgramExercise[];
};

export type ProgramTemplate = {
  id: string;
  name: string;
  short: string;
  blurb: string;
  /** Every Nth week is a deload. */
  deloadEvery: number;
  /** The programme sets its own interval and it can't be changed (5/3/1). */
  fixedDeload: boolean;
  days: ProgramDay[];
};

const ex = (exerciseId: string, sets: number, reps: number, wave = false): ProgramExercise => ({
  exerciseId,
  sets,
  reps,
  ...(wave ? { wave } : {}),
});

const PUSH = [
  ex('Barbell_Bench_Press_-_Medium_Grip', 4, 6),
  ex('Standing_Military_Press', 3, 8),
  ex('Incline_Dumbbell_Press', 3, 10),
  ex('Side_Lateral_Raise', 3, 12),
  ex('Triceps_Pushdown', 3, 12),
];
const PULL = [
  ex('Barbell_Deadlift', 3, 5),
  ex('Pullups', 3, 8),
  ex('Bent_Over_Barbell_Row', 3, 8),
  ex('Face_Pull', 3, 15),
  ex('Barbell_Curl', 3, 10),
];
const LEGS = [
  ex('Barbell_Squat', 4, 6),
  ex('Romanian_Deadlift', 3, 8),
  ex('Leg_Press', 3, 10),
  ex('Lying_Leg_Curls', 3, 12),
  ex('Standing_Calf_Raises', 4, 12),
];

export const PROGRAMS: ProgramTemplate[] = [
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    short: 'PPL',
    blurb: 'Six days, each muscle twice a week. Push Mon & Thu, Pull Tue & Fri, Legs Wed & Sat.',
    deloadEvery: 4,
    fixedDeload: false,
    days: [
      { name: 'Push', weekday: 0, exercises: PUSH },
      { name: 'Pull', weekday: 1, exercises: PULL },
      { name: 'Legs', weekday: 2, exercises: LEGS },
      { name: 'Push', weekday: 3, exercises: PUSH },
      { name: 'Pull', weekday: 4, exercises: PULL },
      { name: 'Legs', weekday: 5, exercises: LEGS },
    ],
  },
  {
    id: 'upper-lower',
    name: 'Upper / Lower',
    short: 'U/L',
    blurb: 'Four days: heavier Mon & Tue, more reps Thu & Fri.',
    deloadEvery: 4,
    fixedDeload: false,
    days: [
      {
        name: 'Upper A',
        weekday: 0,
        exercises: [
          ex('Barbell_Bench_Press_-_Medium_Grip', 4, 5),
          ex('Bent_Over_Barbell_Row', 4, 6),
          ex('Standing_Military_Press', 3, 8),
          ex('Pullups', 3, 8),
          ex('Barbell_Curl', 2, 10),
          ex('Triceps_Pushdown', 2, 12),
        ],
      },
      {
        name: 'Lower A',
        weekday: 1,
        exercises: [
          ex('Barbell_Squat', 4, 5),
          ex('Romanian_Deadlift', 3, 8),
          ex('Leg_Press', 3, 10),
          ex('Standing_Calf_Raises', 4, 12),
          ex('Hanging_Leg_Raise', 3, 10),
        ],
      },
      {
        name: 'Upper B',
        weekday: 3,
        exercises: [
          ex('Incline_Dumbbell_Press', 4, 10),
          ex('Seated_Cable_Rows', 4, 10),
          ex('Seated_Dumbbell_Press', 3, 10),
          ex('Wide-Grip_Lat_Pulldown', 3, 12),
          ex('Hammer_Curls', 2, 12),
          ex('Lying_Triceps_Press', 2, 12),
        ],
      },
      {
        name: 'Lower B',
        weekday: 4,
        exercises: [
          ex('Barbell_Deadlift', 3, 5),
          ex('Dumbbell_Lunges', 3, 10),
          ex('Leg_Extensions', 3, 12),
          ex('Lying_Leg_Curls', 3, 12),
          ex('Standing_Calf_Raises', 4, 15),
        ],
      },
    ],
  },
  {
    id: '531',
    name: '5/3/1',
    short: '5/3/1',
    blurb:
      'Four days, one main lift each, from a training max. Week 1 fives, week 2 threes, week 3 5/3/1, week 4 deload. The max goes up each cycle.',
    deloadEvery: 4,
    fixedDeload: true,
    days: [
      {
        name: 'Press',
        weekday: 0,
        exercises: [ex('Standing_Military_Press', 3, 5, true), ex('Chin-Up', 5, 8), ex('Dips_-_Triceps_Version', 5, 10)],
      },
      {
        name: 'Deadlift',
        weekday: 1,
        exercises: [ex('Barbell_Deadlift', 3, 5, true), ex('Leg_Press', 5, 10), ex('Hanging_Leg_Raise', 5, 10)],
      },
      {
        name: 'Bench',
        weekday: 3,
        exercises: [ex('Barbell_Bench_Press_-_Medium_Grip', 3, 5, true), ex('One-Arm_Dumbbell_Row', 5, 10), ex('Face_Pull', 5, 15)],
      },
      {
        name: 'Squat',
        weekday: 4,
        exercises: [ex('Barbell_Squat', 3, 5, true), ex('Romanian_Deadlift', 5, 10), ex('Lying_Leg_Curls', 5, 10)],
      },
    ],
  },
  {
    id: 'full-body-3',
    name: 'Full body 3×/week',
    short: 'Full body',
    blurb: 'Mon, Wed, Fri: the whole body each time, three different sessions.',
    deloadEvery: 4,
    fixedDeload: false,
    days: [
      {
        name: 'Full body A',
        weekday: 0,
        exercises: [
          ex('Barbell_Squat', 3, 6),
          ex('Barbell_Bench_Press_-_Medium_Grip', 3, 6),
          ex('Bent_Over_Barbell_Row', 3, 8),
          ex('Hanging_Leg_Raise', 3, 10),
        ],
      },
      {
        name: 'Full body B',
        weekday: 2,
        exercises: [
          ex('Barbell_Deadlift', 3, 5),
          ex('Standing_Military_Press', 3, 8),
          ex('Pullups', 3, 8),
          ex('Dumbbell_Lunges', 3, 10),
        ],
      },
      {
        name: 'Full body C',
        weekday: 4,
        exercises: [
          ex('Goblet_Squat', 3, 10),
          ex('Incline_Dumbbell_Press', 3, 10),
          ex('Seated_Cable_Rows', 3, 10),
          ex('Romanian_Deadlift', 3, 10),
        ],
      },
    ],
  },
];

export function programById(id: string | null | undefined): ProgramTemplate | null {
  return PROGRAMS.find((p) => p.id === id) ?? null;
}

/** Saved in settings (key `program`), so it exports and restores with everything else. */
export type ProgramState = {
  templateId: string;
  /** The Monday of week 1, local, "YYYY-MM-DD". */
  startDay: string;
  deloadEvery: number;
  /** The routines it made, one per programme day, in template order. */
  routineIds: string[];
  /** 5/3/1 training maxes for cycle 1, by exercise id. */
  trainingMax?: Record<string, { weight: number; unit: string }>;
};

export function parseProgramState(raw: string | null): ProgramState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object') return null;
    if (!programById(v.templateId)) return null;
    if (typeof v.startDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.startDay)) return null;
    const deloadEvery = Number(v.deloadEvery);
    if (!Number.isInteger(deloadEvery) || deloadEvery < 2 || deloadEvery > 12) return null;
    const routineIds = Array.isArray(v.routineIds) ? v.routineIds.filter((x: unknown) => typeof x === 'string') : [];
    const tm: ProgramState['trainingMax'] = {};
    if (v.trainingMax && typeof v.trainingMax === 'object') {
      for (const [k, t] of Object.entries(v.trainingMax as Record<string, { weight?: unknown; unit?: unknown }>)) {
        const w = Number(t?.weight);
        if (Number.isFinite(w) && w > 0) tm[k] = { weight: w, unit: typeof t?.unit === 'string' ? t.unit : 'lb' };
      }
    }
    return { templateId: v.templateId, startDay: v.startDay, deloadEvery, routineIds, trainingMax: tm };
  } catch {
    return null;
  }
}

const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The Monday on or before `d`, as a local day key. */
export function mondayOf(d: Date): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return localDay(m);
}

export type ProgramWeek = {
  /** 1-based, counting from the start. */
  week: number;
  /** 1-based cycle of `deloadEvery` weeks. */
  cycle: number;
  /** 1 … deloadEvery within the cycle. */
  weekInCycle: number;
  deload: boolean;
};

export function programWeek(state: Pick<ProgramState, 'startDay' | 'deloadEvery'>, today: Date): ProgramWeek {
  const [y, m, d] = state.startDay.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  // Calendar days, so a clock change doesn't shift the week.
  const days = Math.round((now.getTime() - start.getTime()) / 86_400_000);
  const week = Math.max(1, Math.floor(days / 7) + 1);
  const weekInCycle = ((week - 1) % state.deloadEvery) + 1;
  return {
    week,
    cycle: Math.floor((week - 1) / state.deloadEvery) + 1,
    weekInCycle,
    deload: weekInCycle === state.deloadEvery,
  };
}

/** 5/3/1 percentages of the training max for each week of the cycle. */
export const WAVES: Record<1 | 2 | 3 | 4, { pct: number; reps: number }[]> = {
  1: [
    { pct: 0.65, reps: 5 },
    { pct: 0.75, reps: 5 },
    { pct: 0.85, reps: 5 },
  ],
  2: [
    { pct: 0.7, reps: 3 },
    { pct: 0.8, reps: 3 },
    { pct: 0.9, reps: 3 },
  ],
  3: [
    { pct: 0.75, reps: 5 },
    { pct: 0.85, reps: 3 },
    { pct: 0.95, reps: 1 },
  ],
  4: [
    { pct: 0.4, reps: 5 },
    { pct: 0.5, reps: 5 },
    { pct: 0.6, reps: 5 },
  ],
};

const LOWER = /squat|deadlift/i;

/** Training max for a cycle: +5 lb / 2.5 kg upper, +10 lb / 5 kg lower, each cycle. */
export function trainingMaxFor(base: { weight: number; unit: string }, exerciseId: string, cycle: number): number {
  const kg = base.unit.toLowerCase() === 'kg';
  const inc = LOWER.test(exerciseId) ? (kg ? 5 : 10) : kg ? 2.5 : 5;
  return base.weight + inc * Math.max(0, cycle - 1);
}

/**
 * The cycle-1 base that gives `entered` as the training max in `cycle`: the
 * inverse of trainingMaxFor, so editing shows and saves the same number.
 * Null when that would leave nothing (the cycle's increases alone exceed it).
 */
export function baseTrainingMax(entered: number, exerciseId: string, cycle: number, unit: string): number | null {
  const added = trainingMaxFor({ weight: 0, unit }, exerciseId, cycle);
  const base = Math.round((entered - added) * 100) / 100;
  return base > 0 ? base : null;
}

const roundTo = (n: number, step: number) => Math.round(Math.round(n / step) * step * 100) / 100;

export function waveSuggestion(input: {
  base: { weight: number; unit: string };
  exerciseId: string;
  equipment: string | null;
  week: ProgramWeek;
}): Suggestion {
  const wk = Math.min(4, input.week.weekInCycle) as 1 | 2 | 3 | 4;
  const tm = trainingMaxFor(input.base, input.exerciseId, input.week.cycle);
  const step = weightStep(input.base.unit, input.equipment);
  const sets = WAVES[wk].map((w) => ({ weight: roundTo(tm * w.pct, step), reps: w.reps }));
  const label = wk === 4 ? 'DELOAD' : wk === 3 ? '5/3/1' : wk === 2 ? '3s' : '5s';
  const plus = wk === 4 ? '' : ` Last set: as many clean reps as you can (at least ${sets[2].reps}).`;
  return {
    kind: 'plan',
    label,
    unit: input.base.unit,
    sets,
    reason: `Cycle ${input.week.cycle}, week ${wk}: training max ${tm} ${input.base.unit}.${plus}`,
  };
}

/**
 * A lighter version of what last time's numbers suggest: about 90% of last
 * time's top weight, and fewer sets. Used for deload weeks and when you pick
 * a lighter session on a low-readiness day. Null with nothing to go on.
 */
export function lighterSuggestion(input: {
  history: readonly LastPerformance[];
  equipment: string | null;
  why: string;
}): Suggestion | null {
  const [last] = input.history;
  if (!last) return null;
  const top = topWeight(last);
  if (!top) return null;
  const step = weightStep(top.unit, input.equipment);
  const weight = Math.max(step, roundTo(top.weight * 0.9, step));
  return {
    kind: 'deload',
    weight,
    unit: top.unit,
    reason: `${input.why}: ${weight} ${top.unit}. Skip a set or two if you like. Back to normal next time.`,
  };
}

/**
 * Best estimated one-rep max from the history (Epley), times 0.9 — the usual
 * starting training max. Null when there's no weighted set to go on.
 */
export function estimateTrainingMax(history: readonly LastPerformance[], equipment: string | null): { weight: number; unit: string } | null {
  let best: { e1rm: number; unit: string } | null = null;
  for (const p of history) {
    for (const s of p.sets) {
      if (s.weight == null || s.weight <= 0 || s.reps == null || s.reps <= 0 || s.reps > 12) continue;
      const e1rm = s.weight * (1 + s.reps / 30);
      if (!best || e1rm > best.e1rm) best = { e1rm, unit: s.weightUnit ?? 'lb' };
    }
  }
  if (!best) return null;
  return { weight: roundTo(best.e1rm * 0.9, weightStep(best.unit, equipment)), unit: best.unit };
}

/** The exercise ids a programme runs as waves (5/3/1 main lifts). */
export function waveLifts(t: ProgramTemplate): string[] {
  return [...new Set(t.days.flatMap((d) => d.exercises.filter((e) => e.wave).map((e) => e.exerciseId)))];
}

/** The line for the Train tab: "PPL · week 3 · deload week". */
export function programHeadline(t: ProgramTemplate, w: ProgramWeek): string {
  return `${t.short} · week ${w.week}${w.deload ? ' · deload week' : ''}`;
}

export type ProgramContext = {
  state: ProgramState | null;
  week: ProgramWeek | null;
  /** You chose a lighter session today (low readiness). */
  light: boolean;
};

/**
 * The suggestion a session shows, once the programme has had its say:
 * a 5/3/1 wave for a main lift with a training max, a lighter version in a
 * deload week or a session you chose to go easy in, else the usual one.
 */
export function programSuggestion(input: {
  ctx: ProgramContext;
  routineId: string | null;
  exerciseId: string;
  equipment: string | null;
  history: readonly LastPerformance[];
  base: Suggestion | null;
}): Suggestion | null {
  const { ctx } = input;
  const inProgram = !!(ctx.state && input.routineId && ctx.state.routineIds.includes(input.routineId));
  const t = inProgram ? programById(ctx.state!.templateId) : null;
  const isWave = !!t?.days.some((d) => d.exercises.some((e) => e.wave && e.exerciseId === input.exerciseId));
  const tm = ctx.state?.trainingMax?.[input.exerciseId];
  if (inProgram && isWave && tm && ctx.week) {
    // 5/3/1's own week 4 is its deload; a light session uses those numbers too.
    const week = ctx.light ? { ...ctx.week, weekInCycle: 4 } : ctx.week;
    return waveSuggestion({ base: tm, exerciseId: input.exerciseId, equipment: input.equipment, week });
  }
  if (ctx.light) {
    return lighterSuggestion({ history: input.history, equipment: input.equipment, why: 'Lighter session' }) ?? input.base;
  }
  if (inProgram && ctx.week?.deload) {
    return (
      lighterSuggestion({ history: input.history, equipment: input.equipment, why: `Deload week (week ${ctx.week.week})` }) ??
      input.base
    );
  }
  return input.base;
}
