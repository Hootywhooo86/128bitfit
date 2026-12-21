import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from './schema';

/**
 * The live workout no longer reloads everything after a tick: it writes the
 * set in one update and re-reads only this session's sets (live-sets.ts),
 * merging them in with withSets (lib/live-workout.ts).
 *
 * The proof that nothing changed: after every kind of set-only change, the
 * merged workout must equal what a full loadActiveWorkout returns — on a
 * history big enough that the full reload is visibly the slow part.
 */
const sqlite = new DatabaseSync(':memory:');
const proxy = drizzle(
  async (query, params, method) => {
    const stmt = sqlite.prepare(query);
    if (method === 'run') {
      stmt.run(...(params as never[]));
      return { rows: [] };
    }
    const rows = stmt.all(...(params as never[])).map((r) => Object.values(r));
    return { rows: method === 'get' ? (rows[0] ?? []) : rows } as { rows: unknown[] };
  },
  { schema }
);
vi.mock('./client', () => ({ db: proxy, sqlite: { execSync: (s: string) => sqlite.exec(s) } }));
vi.mock('@/lib/health/mirror', () => ({ mirrorWorkout: () => undefined, mirrorWorkoutRemoved: () => undefined }));
vi.mock('@/lib/widget-refresh', () => ({ widgetsChanged: () => undefined }));

const q = await import('./workout-queries');
const { loadSessionSets } = await import('./workout/live-sets');
const { withSets } = await import('@/lib/live-workout');
const { ensureIndexes } = await import('./import');

const migrations = readdirSync(join(__dirname, '..', 'drizzle'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(__dirname, '..', 'drizzle', f), 'utf8'));

function reset() {
  for (const t of sqlite.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all()) {
    sqlite.exec(`drop table if exists "${(t as { name: string }).name}"`);
  }
  for (const m of migrations) for (const s of m.split('--> statement-breakpoint')) if (s.trim()) sqlite.exec(s);
}

const DAY = 86_400;
const T0 = 1_700_000_000;
const EXERCISES = 40;

/**
 * Three years of training four days a week — 600 sessions, six exercises of
 * four working sets and a warm-up each, 18,000 sets — and today's session
 * in progress with six exercises.
 */
function seed(sessions = 600) {
  const ex = sqlite.prepare("insert into exercises (id, name, category, primary_muscles, images) values (?, ?, 'strength', '[\"chest\"]', '[]')");
  for (let i = 0; i < EXERCISES; i++) ex.run(`ex${i}`, `Exercise ${i}`);
  const ses = sqlite.prepare('insert into workout_sessions (id, started_at, ended_at, status) values (?, ?, ?, ?)');
  const se = sqlite.prepare('insert into session_exercises (id, session_id, exercise_id, position, track) values (?, ?, ?, ?, ?)');
  const st = sqlite.prepare(
    'insert into sets (id, session_exercise_id, set_index, reps, weight, weight_unit, completed, is_warmup, set_type, distance_m) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  sqlite.exec('begin');
  for (let s = 0; s < sessions; s++) {
    const sid = `s${s}`;
    ses.run(sid, T0 + s * 2 * DAY, T0 + s * 2 * DAY + 3600, 'completed');
    for (let p = 0; p < 6; p++) {
      const seId = `${sid}-${p}`;
      se.run(seId, sid, `ex${(s * 3 + p) % EXERCISES}`, p, 'reps');
      st.run(`${seId}-w`, seId, 0, 10, 45, 'lb', 1, 1, 'normal', null);
      for (let k = 1; k <= 4; k++) st.run(`${seId}-${k}`, seId, k, 5, 100 + (s % 50) + k, 'lb', 1, 0, 'normal', null);
    }
  }
  ses.run('now', T0 + sessions * 2 * DAY, null, 'in_progress');
  for (let p = 0; p < 6; p++) {
    const seId = `now-${p}`;
    se.run(seId, 'now', `ex${p}`, p, 'reps');
    st.run(`${seId}-w`, seId, 0, 10, 45, 'lb', 0, 1, 'normal', null);
    for (let k = 1; k <= 4; k++) st.run(`${seId}-${k}`, seId, k, 5, 150, 'lb', 0, 0, 'normal', null);
  }
  sqlite.exec('commit');
}

/** The tick as the screen used to do it: two writes, then a full reload. */
async function oldTick(setId: string, weight: number, reps: number) {
  await q.completeSet(setId, { weight, reps, distanceM: null });
  await q.updateSet(setId, { weightUnit: 'lb' });
  return q.loadActiveWorkout('now');
}

/** The tick as it is now: one write, then this session's sets. */
async function newTick(w: Awaited<ReturnType<typeof q.loadActiveWorkout>>, setId: string, weight: number, reps: number) {
  await q.updateSet(setId, { completed: true, weight, reps, distanceM: null, weightUnit: 'lb' });
  return withSets(w!, await loadSessionSets('now'));
}

beforeEach(() => reset());

describe('a tick re-reads sets, not the whole workout', () => {
  it('ticks to exactly what a full reload shows', async () => {
    seed(30);
    const w0 = (await q.loadActiveWorkout('now'))!;
    const merged = await newTick(w0, 'now-2-1', 155, 6);
    expect(merged).toEqual(await q.loadActiveWorkout('now'));
    expect(merged.exercises[2].sets[1]).toMatchObject({ completed: true, weight: 155, reps: 6, weightUnit: 'lb' });
  });

  it('writes the same row the old two-write tick did', async () => {
    seed(5);
    await oldTick('now-0-1', 160, 5);
    const a = sqlite.prepare("select * from sets where id = 'now-0-1'").get();
    reset();
    seed(5);
    const w0 = (await q.loadActiveWorkout('now'))!;
    await newTick(w0, 'now-0-1', 160, 5);
    expect(sqlite.prepare("select * from sets where id = 'now-0-1'").get()).toEqual(a);
  });

  it('stays equal through an untick, an added set, a warm-up, a removed set and a kg weight', async () => {
    seed(30);
    let w = (await q.loadActiveWorkout('now'))!;
    const step = async (work: () => Promise<unknown>) => {
      await work();
      w = withSets(w, await loadSessionSets('now'));
      expect(w).toEqual(await q.loadActiveWorkout('now'));
    };
    await step(() => q.updateSet('now-1-1', { completed: true, weight: 100, reps: 5, distanceM: null, weightUnit: 'kg' }));
    await step(() => q.updateSet('now-1-1', { completed: false }));
    await step(() => q.addSet('now-3'));
    await step(() => q.addSet('now-3', { isWarmup: true }));
    await step(() => q.addSet('now-4', { setType: 'drop' }));
    await step(() => q.deleteSet('now-4-4'));
    // A stepped weight written straight through shows on the next re-read.
    await step(() => q.updateSet('now-5-2', { weight: 172.5, weightUnit: 'lb' }));
  });

  it('keeps every untouched exercise as the same object', async () => {
    seed(5);
    const w0 = (await q.loadActiveWorkout('now'))!;
    const w1 = await newTick(w0, 'now-2-1', 150, 5);
    w1.exercises.forEach((ex, i) => (i === 2 ? expect(ex).not.toBe(w0.exercises[i]) : expect(ex).toBe(w0.exercises[i])));
    expect(withSets(w1, await loadSessionSets('now'))).toBe(w1);
  });

  it('is much cheaper than a full reload on three years of history', async () => {
    seed(600);
    const time = async (label: string, fn: (i: number) => Promise<unknown>, n = 20) => {
      await fn(0);
      const t = performance.now();
      for (let i = 1; i <= n; i++) await fn(i);
      const ms = (performance.now() - t) / n;
      console.log(`[bench] ${label}: ${ms.toFixed(2)} ms per tick`);
      return ms;
    };
    let w = (await q.loadActiveWorkout('now'))!;
    const ids = Array.from({ length: 24 }, (_, i) => `now-${i % 6}-${1 + Math.floor(i / 6)}`);
    const oldNoIdx = await time('old tick, no indexes', (i) => oldTick(ids[i % 24], 150 + i, 5));
    const newNoIdx = await time('new tick, no indexes', async (i) => (w = await newTick(w, ids[i % 24], 150 + i, 5)));
    ensureIndexes();
    const oldIdx = await time('old tick, indexes', (i) => oldTick(ids[i % 24], 150 + i, 5));
    const newIdx = await time('new tick, indexes', async (i) => (w = await newTick(w, ids[i % 24], 150 + i, 5)));
    const full = await time('loadActiveWorkout (screen open), indexes', () => q.loadActiveWorkout('now'));
    expect(newNoIdx).toBeLessThan(oldNoIdx);
    expect(newIdx).toBeLessThan(oldIdx);
    expect(full).toBeGreaterThan(0);
    expect(w).toEqual(await q.loadActiveWorkout('now'));
  });
});
