import { eq, inArray } from 'drizzle-orm';
import {
  mondayOf,
  parseProgramState,
  programById,
  programWeek,
  type ProgramContext,
  type ProgramState,
} from '@/lib/programs';
import { db } from './client';
import { setWeekPlan } from './schedule-settings';
import { exercises, settings } from './schema';
import { getSetting, setSetting } from './settings-store';
import { createRoutine } from './workout/routines';

const KEY = 'program';
const LIGHT_KEY = 'light_sessions';

export async function getProgram(): Promise<ProgramState | null> {
  return parseProgramState(await getSetting(KEY));
}

/**
 * Makes one routine per distinct programme day ("PPL · Push"), puts them on
 * the weekly schedule with the other days as rest, and starts week 1 this
 * week. Existing routines are left alone; the old schedule is replaced.
 */
export async function applyProgram(
  templateId: string,
  opts: { deloadEvery?: number; trainingMax?: ProgramState['trainingMax']; today?: Date } = {}
): Promise<ProgramState> {
  const t = programById(templateId);
  if (!t) throw new Error('That programme no longer exists.');
  const byName = new Map<string, string>();
  const routineIds: string[] = [];
  for (const day of t.days) {
    let id = byName.get(day.name);
    if (!id) {
      id = await createRoutine({
        name: `${t.short} · ${day.name}`,
        notes: `From the ${t.name} programme.`,
        exercises: day.exercises.map((e) => ({
          exerciseId: e.exerciseId,
          targetSets: e.sets,
          targetReps: e.reps,
          restSeconds: null,
        })),
      });
      byName.set(day.name, id);
    }
    routineIds.push(id);
  }
  const week: (string | 'rest')[] = Array(7).fill('rest');
  t.days.forEach((d, i) => (week[d.weekday] = routineIds[i]));
  await setWeekPlan(week);
  const state: ProgramState = {
    templateId,
    startDay: mondayOf(opts.today ?? new Date()),
    deloadEvery: t.fixedDeload ? t.deloadEvery : (opts.deloadEvery ?? t.deloadEvery),
    routineIds,
    trainingMax: opts.trainingMax ?? {},
  };
  await setSetting(KEY, JSON.stringify(state));
  return state;
}

/** Ends the programme. Its routines and the schedule stay; you can keep using them. */
export async function stopProgram(): Promise<void> {
  await db.delete(settings).where(eq(settings.key, KEY));
}

export async function setTrainingMax(exerciseId: string, weight: number, unit: string): Promise<void> {
  const p = await getProgram();
  if (!p) return;
  p.trainingMax = { ...(p.trainingMax ?? {}), [exerciseId]: { weight, unit } };
  await setSetting(KEY, JSON.stringify(p));
}

/** Sessions you chose to go lighter in (low readiness). Newest last, last 30 kept. */
export async function markLightSession(sessionId: string): Promise<void> {
  const list = await lightSessions();
  await setSetting(LIGHT_KEY, JSON.stringify([...list.filter((x) => x !== sessionId), sessionId].slice(-30)));
}

async function lightSessions(): Promise<string[]> {
  try {
    const v = JSON.parse((await getSetting(LIGHT_KEY)) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export { programSuggestion } from '@/lib/programs';

export async function programContext(sessionId: string, startedAt: Date | null): Promise<ProgramContext> {
  const [state, light] = await Promise.all([getProgram(), lightSessions()]);
  return {
    state,
    week: state ? programWeek(state, startedAt ?? new Date()) : null,
    light: light.includes(sessionId),
  };
}

/** Names for the exercises a programme uses, for showing it before it's applied. */
export async function exerciseNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db.select({ id: exercises.id, name: exercises.name }).from(exercises).where(inArray(exercises.id, ids));
  return new Map(rows.map((r) => [r.id, r.name]));
}
