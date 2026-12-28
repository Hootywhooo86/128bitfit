import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from './schema';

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
vi.mock('./client', () => ({ db: proxy }));

const { listRegulars, REGULARS_MAX } = await import('./regular-queries');

const migrations = readdirSync(join(__dirname, '..', 'drizzle'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(__dirname, '..', 'drizzle', f), 'utf8'));

beforeEach(() => {
  for (const t of sqlite.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all()) {
    sqlite.exec(`drop table if exists "${(t as { name: string }).name}"`);
  }
  for (const m of migrations) for (const s of m.split('--> statement-breakpoint')) if (s.trim()) sqlite.exec(s);
});

const NOW = new Date('2026-12-27T12:00:00Z');
let n = 0;
/** One workout, `daysAgo`, with a set of each exercise. */
function workout(daysAgo: number, ids: string[], { status = 'completed', done = 1, setsEach = 1 } = {}) {
  const w = `w${n++}`;
  sqlite.prepare('insert into workout_sessions (id, started_at, status) values (?, ?, ?)').run(w, NOW.getTime() / 1000 - daysAgo * 86_400, status);
  ids.forEach((id, i) => {
    sqlite.prepare("insert or ignore into exercises (id, name, category, primary_muscles, secondary_muscles) values (?, ?, 'strength', '[]', '[]')").run(id, id);
    sqlite.prepare('insert into session_exercises (id, session_id, exercise_id, position) values (?, ?, ?, ?)').run(`${w}-${i}`, w, id, i);
    for (let k = 0; k < setsEach; k++) {
      sqlite.prepare('insert into sets (id, session_exercise_id, set_index, completed) values (?, ?, ?, ?)').run(`${w}-${i}-${k}`, `${w}-${i}`, k, done);
    }
  });
}
const names = async () => (await listRegulars(NOW)).map((r) => r.exerciseId);

describe('listRegulars', () => {
  it('is empty before any workout is finished', async () => {
    workout(0, ['bench'], { status: 'in_progress' });
    expect(await listRegulars(NOW)).toEqual([]);
  });

  it('counts workouts, not sets', async () => {
    workout(3, ['bench'], { setsEach: 5 });
    workout(2, ['hack squat']);
    workout(1, ['hack squat']);
    expect(await listRegulars(NOW)).toEqual([
      { exerciseId: 'hack squat', workouts: 2 },
      { exerciseId: 'bench', workouts: 1 },
    ]);
  });

  it('leaves out discarded workouts and exercises with nothing ticked', async () => {
    workout(2, ['bench'], { status: 'discarded' });
    workout(1, ['curl'], { done: 0 });
    expect(await names()).toEqual([]);
  });

  it('puts what you do now ahead of an old favourite', async () => {
    for (const d of [400, 410, 420, 430]) workout(d, ['deadlift']);
    workout(5, ['leg press']);
    expect(await names()).toEqual(['leg press', 'deadlift']);
  });

  it('stops at the limit', async () => {
    workout(1, Array.from({ length: REGULARS_MAX + 5 }, (_, i) => `ex${i}`));
    expect(await names()).toHaveLength(REGULARS_MAX);
  });
});
