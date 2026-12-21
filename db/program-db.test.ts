import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from './schema';

/** Starting, stopping and restarting a programme against a real schema. */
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
// settings-queries reaches React Native through the widget refresh.
vi.mock('./settings-queries', async () => await import('./settings-store'));

const { applyProgram, getProgram, setTrainingMax, stopProgram } = await import('./program-queries');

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

const routineCount = () => (sqlite.prepare('select count(*) as n from routines').get() as { n: number }).n;

describe('applyProgram', () => {
  it('reuses its own routines when a programme is stopped and started again', async () => {
    const first = await applyProgram('ppl', { today: new Date(2026, 11, 2) });
    expect(routineCount()).toBe(3);
    await stopProgram();
    const again = await applyProgram('ppl', { today: new Date(2026, 11, 9) });
    expect(routineCount()).toBe(3);
    expect(again.routineIds).toEqual(first.routineIds);
  });

  it('does not reuse a routine the user made with the same name', async () => {
    sqlite.exec("insert into routines (id, name, notes) values ('mine', 'PPL · Push', 'my own')");
    const s = await applyProgram('ppl', { today: new Date(2026, 11, 2) });
    expect(s.routineIds).not.toContain('mine');
  });

  it('switching programmes adds the new one and keeps the old routines', async () => {
    await applyProgram('ppl', { today: new Date(2026, 11, 2) });
    await applyProgram('upper-lower', { today: new Date(2026, 11, 2) });
    expect(routineCount()).toBe(7);
  });
});

describe('setTrainingMax', () => {
  it('stores what you enter for the current cycle as the cycle-1 base', async () => {
    await applyProgram('531', {
      today: new Date(2026, 10, 2),
      trainingMax: { Barbell_Squat: { weight: 200, unit: 'lb' } },
    });
    // Cycle 2 of 5/3/1: squat TM is base + 10.
    await setTrainingMax('Barbell_Squat', 250, 'lb', 2);
    const p = await getProgram();
    expect(p?.trainingMax?.Barbell_Squat).toEqual({ weight: 240, unit: 'lb' });
  });

  it('refuses a number that would leave the base at or below zero', async () => {
    await applyProgram('531', { today: new Date(2026, 10, 2), trainingMax: { Barbell_Squat: { weight: 200, unit: 'lb' } } });
    await expect(setTrainingMax('Barbell_Squat', 15, 'lb', 3)).rejects.toThrow();
  });

  it('says so when there is no programme to save into', async () => {
    await expect(setTrainingMax('Barbell_Squat', 200, 'lb', 1)).rejects.toThrow();
  });
});
