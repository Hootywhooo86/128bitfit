/**
 * What to lift next time: one suggestion per exercise, from what you did.
 *
 * Double progression, the plain version most programmes use:
 * - Every working set at the top weight reached the target reps → go up one
 *   step (5 lb, 2.5 kg; 2 kg on dumbbells).
 * - Some fell short → stay, and the target is to get every set there.
 * - Stuck at the same weight for three sessions without the reps rising →
 *   drop about 10% and build back. A stall is information, not a failure.
 * - Bodyweight work → one more rep instead of more weight.
 *
 * The target is the routine's rep target when there is one, otherwise the
 * reps of the first set at that weight last time.
 *
 * It only ever suggests. Last time's weights still pre-fill as before; this
 * is a line under the exercise with a USE button, so logging is no slower.
 *
 * Pure.
 */
import type { LastPerformance } from './set-prefill';

export type Suggestion =
  | { kind: 'up' | 'deload'; weight: number; unit: string; reason: string }
  | { kind: 'hold'; weight: number; unit: string; reason: string }
  | { kind: 'reps'; reps: number; reason: string }
  /** A programme's prescription, set by set (5/3/1 waves). */
  | { kind: 'plan'; label: string; unit: string; sets: { weight: number; reps: number }[]; reason: string };

const round = (n: number, step: number) => Math.round(n / step) * step;
const clean = (n: number) => Math.round(n * 100) / 100;

/** One step of weight for this unit and equipment. */
export function weightStep(unit: string, equipment: string | null): number {
  const kg = unit.toLowerCase() === 'kg';
  if (kg) return /dumbbell|kettlebell/i.test(equipment ?? '') ? 2 : 2.5;
  return 5;
}

/** The heaviest weight in a session and the reps done at it. */
export function topWeight(p: LastPerformance): { weight: number; reps: number[]; unit: string } | null {
  const weighted = p.sets.filter((s) => s.weight != null && s.weight > 0 && s.reps != null);
  if (weighted.length === 0) return null;
  const weight = Math.max(...weighted.map((s) => s.weight as number));
  const at = weighted.filter((s) => s.weight === weight);
  return { weight, reps: at.map((s) => s.reps as number), unit: at[0].weightUnit ?? 'lb' };
}

export function suggestNext(input: {
  /** Newest first. The first is last time. */
  history: readonly LastPerformance[];
  targetReps?: number | null;
  equipment?: string | null;
}): Suggestion | null {
  const [last] = input.history;
  if (!last || last.sets.length === 0) return null;

  const top = topWeight(last);
  if (!top) {
    // Bodyweight: reps only.
    const reps = last.sets.map((s) => s.reps).filter((r): r is number => r != null && r > 0);
    if (reps.length === 0) return null;
    const target = input.targetReps ?? reps[0];
    if (reps.every((r) => r >= target)) {
      return { kind: 'reps', reps: target + 1, reason: `You got ${target} on every set. Try ${target + 1}.` };
    }
    return null;
  }

  const target = input.targetReps ?? top.reps[0];
  const step = weightStep(top.unit, input.equipment ?? null);
  const sets = top.reps.length;

  // Stall: the same top weight the last three times, and the total reps at
  // it not going up.
  const tops = input.history.slice(0, 3).map(topWeight);
  if (tops.length === 3 && tops.every((t) => t && t.weight === top.weight && t.unit === top.unit)) {
    const best = tops.map((t) => (t as { reps: number[] }).reps.reduce((a, b) => a + b, 0));
    const hitNow = top.reps.every((r) => r >= target);
    if (!hitNow && best[0] <= best[2]) {
      const weight = clean(Math.max(step, round(top.weight * 0.9, step)));
      return {
        kind: 'deload',
        weight,
        unit: top.unit,
        reason: `Same ${clean(top.weight)} ${top.unit} three times without more reps. Drop to ${weight} and build back up.`,
      };
    }
  }

  if (top.reps.every((r) => r >= target)) {
    const weight = clean(top.weight + step);
    return {
      kind: 'up',
      weight,
      unit: top.unit,
      reason: `You hit ${sets}×${target} at ${clean(top.weight)} last time.`,
    };
  }
  return {
    kind: 'hold',
    weight: clean(top.weight),
    unit: top.unit,
    reason: `Stay at ${clean(top.weight)} until you get ${target} on every set.`,
  };
}
