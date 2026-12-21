import { asc, eq } from 'drizzle-orm';
import { db } from '../client';
import { sessionExercises, sets, type WorkoutSet } from '../schema';

/**
 * Every set of one session, in set order — one indexed query.
 *
 * What the live workout re-reads after a change that only touches sets (a
 * tick, an untick, a set added or removed). The rest of loadActiveWorkout —
 * bests, last time, suggestions — is built from other sessions and cannot
 * change when a set of this one does, so reading it all again per tick was
 * several history-wide queries spent on nothing. lib/live-workout.ts merges
 * the rows back in.
 */
export async function loadSessionSets(sessionId: string): Promise<WorkoutSet[]> {
  const rows = await db
    .select({ set: sets })
    .from(sets)
    .innerJoin(sessionExercises, eq(sets.sessionExerciseId, sessionExercises.id))
    .where(eq(sessionExercises.sessionId, sessionId))
    .orderBy(asc(sets.setIndex));
  return rows.map((r) => r.set);
}
