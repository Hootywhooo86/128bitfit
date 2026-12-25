import type { ActiveWorkout } from '@/db/workout-queries';
import type { WorkoutSet } from '@/db/schema';

/**
 * The live workout with its sets replaced by freshly read ones.
 *
 * `rows` is every set of the session (db/workout/live-sets.ts), in set order.
 * Each exercise gets the rows that belong to it, in that order — exactly the
 * grouping loadActiveWorkout does — so the result equals a full reload
 * whenever only sets changed. An exercise whose sets are unchanged keeps its
 * object, so nothing downstream sees a change that did not happen.
 *
 * Pure.
 */
export function withSets(workout: ActiveWorkout, rows: readonly WorkoutSet[]): ActiveWorkout {
  const bySe = new Map<string, WorkoutSet[]>();
  for (const row of rows) {
    const list = bySe.get(row.sessionExerciseId) ?? [];
    list.push(row);
    bySe.set(row.sessionExerciseId, list);
  }
  let changed = false;
  const exercises = workout.exercises.map((se) => {
    const next = bySe.get(se.id) ?? [];
    if (sameSets(se.sets, next)) return se;
    changed = true;
    return { ...se, sets: next };
  });
  return changed ? { ...workout, exercises } : workout;
}

/** The live workout with these sets' numbers changed, for showing an edit before it is read back. */
export function withPatchedSets(
  workout: ActiveWorkout,
  patches: ReadonlyMap<string, Partial<WorkoutSet>>
): ActiveWorkout {
  return {
    ...workout,
    exercises: workout.exercises.map((se) =>
      se.sets.some((s) => patches.has(s.id))
        ? { ...se, sets: se.sets.map((s) => (patches.has(s.id) ? { ...s, ...patches.get(s.id) } : s)) }
        : se
    ),
  };
}

function sameSets(a: readonly WorkoutSet[], b: readonly WorkoutSet[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    for (const k of Object.keys(y) as (keyof WorkoutSet)[]) if (x[k] !== y[k]) return false;
  }
  return true;
}
