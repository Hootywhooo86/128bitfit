import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from './schema';

/** A Cronometer or MyFitnessPal diary goes in once; the same file again adds nothing. */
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
vi.mock('@/lib/widget-refresh', () => ({ widgetsChanged: () => undefined }));
vi.mock('@/lib/health/mirror', () => ({}));

const { importFoodLogs } = await import('./import-food');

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

const logs = [
  { date: '2026-12-01', time: '07:42', meal: 'breakfast' as const, name: 'Egg, Whole, Raw', amount: '2 large', calories: 143, protein: 12.6, fat: 9.5, carb: 0.7 },
  { date: '2026-12-01', time: null, meal: 'lunch' as const, name: 'MyFitnessPal lunch', amount: null, calories: 600, protein: null, fat: null, carb: 70 },
];

describe('importFoodLogs', () => {
  it('adds each entry once, at its time, with unknown macros kept unknown', async () => {
    expect(await importFoodLogs(logs, 'Cronometer')).toEqual({ added: 2, duplicatesSkipped: 0, days: 1 });
    const rows = sqlite.prepare('select custom_name, meal_type, logged_at, protein, carb, notes, serving_unit from food_logs order by logged_at').all() as Record<string, unknown>[];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ custom_name: 'Egg, Whole, Raw', meal_type: 'breakfast', serving_unit: '2 large', notes: 'Imported from Cronometer' });
    expect(new Date(Number(rows[0].logged_at) * 1000).getHours()).toBe(7);
    expect(rows[1]).toMatchObject({ protein: null, carb: 70 });
  });

  it('adds nothing when the same file is imported again', async () => {
    await importFoodLogs(logs, 'Cronometer');
    expect(await importFoodLogs(logs, 'Cronometer')).toEqual({ added: 0, duplicatesSkipped: 2, days: 1 });
    expect((sqlite.prepare('select count(*) as n from food_logs').get() as { n: number }).n).toBe(2);
  });

  it('keeps the same food eaten twice in one meal, and still adds nothing on a re-import', async () => {
    const twice = [logs[0], { ...logs[0], time: '07:50' }, logs[1]];
    expect(await importFoodLogs(twice, 'Cronometer')).toEqual({ added: 3, duplicatesSkipped: 0, days: 1 });
    expect(await importFoodLogs(twice, 'Cronometer')).toEqual({ added: 0, duplicatesSkipped: 3, days: 1 });
    expect((sqlite.prepare('select count(*) as n from food_logs').get() as { n: number }).n).toBe(3);
  });
});
