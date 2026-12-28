import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './client';
import { exercises, sessionExercises, sets, workoutSessions } from './schema';

/** Long enough for a whole week's rotation of machines, short enough to scan. */
export const REGULARS_MAX = 30;

export type Regular = { exerciseId: string; workouts: number };

/**
 * The exercises you do most, worked out from finished workouts.
 *
 * Counted by workouts, not sets, so five sets of bench once does not beat a
 * machine you use every week. The last 90 days rank first, so a lift you have
 * dropped, or years of imported history, makes way for what you do now.
 */
export async function listRegulars(now = new Date()): Promise<Regular[]> {
  const since = Math.floor(now.getTime() / 1000) - 90 * 86_400;
  const workouts = sql<number>`count(distinct ${workoutSessions.id})`;
  const recent = sql<number>`count(distinct case when ${workoutSessions.startedAt} >= ${since} then ${workoutSessions.id} end)`;
  const rows = await db
    .select({ exerciseId: sessionExercises.exerciseId, workouts })
    .from(sessionExercises)
    .innerJoin(workoutSessions, eq(workoutSessions.id, sessionExercises.sessionId))
    .innerJoin(sets, eq(sets.sessionExerciseId, sessionExercises.id))
    .innerJoin(exercises, eq(exercises.id, sessionExercises.exerciseId))
    .where(and(eq(workoutSessions.status, 'completed'), eq(sets.completed, true)))
    .groupBy(sessionExercises.exerciseId)
    .orderBy(desc(recent), desc(workouts), desc(sql`max(${workoutSessions.startedAt})`))
    .limit(REGULARS_MAX);
  return rows.map((r) => ({ exerciseId: r.exerciseId, workouts: Number(r.workouts) }));
}
