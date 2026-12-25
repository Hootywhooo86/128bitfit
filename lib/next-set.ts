/**
 * Fewer taps per set: which set comes next, and which later sets should follow
 * a number you just changed. Pure.
 */
import type { WorkoutSet } from '@/db/schema';

type SetLike = Pick<
  WorkoutSet,
  'id' | 'completed' | 'isWarmup' | 'setType' | 'weight' | 'weightUnit' | 'reps' | 'distanceM'
>;
type Numbers = Partial<Pick<WorkoutSet, 'weight' | 'weightUnit' | 'reps' | 'distanceM'>>;

/**
 * What the sets after `setId` should become when its numbers change.
 *
 * Weight follows into later open working sets that held the same weight, or
 * none: those were copies of this one. A set holding a different weight was
 * meant to, so a pyramid or a 5/3/1 wave is left alone. Reps and metres only
 * fill blanks, because fewer reps on set one says nothing about set two.
 */
export function carryDown(sets: readonly SetLike[], setId: string, patch: Numbers): Map<string, Numbers> {
  const out = new Map<string, Numbers>();
  const at = sets.findIndex((s) => s.id === setId);
  const from = sets[at];
  if (!from || from.isWarmup || from.setType !== 'normal') return out;
  for (const s of sets.slice(at + 1)) {
    if (s.completed || s.isWarmup || s.setType !== 'normal') continue;
    const next: Numbers = {};
    if (patch.weight != null && s.weight !== patch.weight && (s.weight == null || s.weight === from.weight)) {
      next.weight = patch.weight;
      if (patch.weightUnit) next.weightUnit = patch.weightUnit;
    }
    if (patch.reps != null && s.reps == null) next.reps = patch.reps;
    if (patch.distanceM != null && s.distanceM == null) next.distanceM = patch.distanceM;
    if (Object.keys(next).length > 0) out.set(s.id, next);
  }
  return out;
}

export type NextSet<E> = { exercise: E; set: WorkoutSet; number: number };

/**
 * The set the big LOG button logs: the first open one in the current exercise,
 * then in the ones after it, then in any skipped earlier. Null when nothing is
 * open, or when that set has no reps or metres yet — there is nothing to log
 * until you say what you did.
 */
export function nextSetToLog<E extends { id: string; track: 'reps' | 'distance'; sets: WorkoutSet[] }>(
  exercises: readonly E[],
  currentId: string | null
): NextSet<E> | null {
  const start = Math.max(0, exercises.findIndex((e) => e.id === currentId));
  for (const exercise of [...exercises.slice(start), ...exercises.slice(0, start)]) {
    const i = exercise.sets.findIndex((s) => !s.completed);
    if (i < 0) continue;
    const set = exercise.sets[i];
    const amount = exercise.track === 'distance' ? set.distanceM : set.reps;
    return amount == null ? null : { exercise, set, number: i + 1 };
  }
  return null;
}

/** "135 LB × 8", "40 KG × 20 M", or "12 REPS" with no weight. */
export function describeNext(set: Pick<WorkoutSet, 'weight' | 'reps' | 'distanceM'>, unit: string): string {
  const amount = set.reps != null ? `${set.reps}` : `${set.distanceM} M`;
  if (set.weight == null) return set.reps != null ? `${amount} REPS` : amount;
  return `${set.weight} ${unit.toUpperCase()} × ${amount}`;
}

/** What finishing now does with the sets you have not ticked. */
export function finishNote(sets: readonly { completed: boolean }[]): string {
  const open = sets.filter((s) => !s.completed).length;
  if (sets.length === 0 || open === sets.length) return 'No sets are ticked, so this workout will have none logged.';
  if (open === 0) return 'Every set is ticked.';
  return `${open} set${open === 1 ? ' is' : 's are'} not ticked and will not count.`;
}
