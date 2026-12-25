import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from './schema';

/** Usual, same as yesterday and the to-sort box, against a real schema. */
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
vi.mock('@/lib/health/mirror', () => ({
  mirrorMeal: () => undefined,
  mirrorMealRemoved: () => undefined,
  mirrorWater: () => undefined,
  mirrorWaterRemoved: () => undefined,
}));

const { insertFoodLog, listFoodLogsForDay } = await import('./food-queries');
const { setSetting } = await import('./settings-store');
const { addSnap, copyYesterday, getUsuals, listSnaps, logUsual, logUsualFromOutside, removeSnap } = await import(
  './quick-log-queries'
);

const migrations = readdirSync(join(__dirname, '..', 'drizzle'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(__dirname, '..', 'drizzle', f), 'utf8'));

beforeEach(() => {
  sqlite.exec('pragma foreign_keys = off');
  for (const t of sqlite.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all()) {
    sqlite.exec(`drop table if exists "${(t as { name: string }).name}"`);
  }
  for (const m of migrations) for (const s of m.split('--> statement-breakpoint')) if (s.trim()) sqlite.exec(s);
});

const NOW = new Date();
NOW.setHours(22, 0, 0, 0);
const daysAgo = (n: number, hour = 8) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const eat = (name: string, loggedAt: Date, mealType: schema.MealType = 'breakfast', protein: number | null = 10) =>
  insertFoodLog({ customName: name, mealType, loggedAt, servings: 1, calories: 200, protein, fat: 5, carb: 20 });
const names = async (day: Date) => (await listFoodLogsForDay(day)).map((l) => l.displayName).sort();

describe('logUsual', () => {
  beforeEach(async () => {
    for (const n of [1, 2, 3]) {
      await eat('Oats', daysAgo(n));
      await eat('Coffee', daysAgo(n), 'breakfast', null);
    }
  });

  it('logs it once, even on a double tap', async () => {
    const [a, b] = await Promise.all([logUsual('breakfast', NOW, NOW), logUsual('breakfast', NOW, NOW)]);
    expect([a.logged, b.logged]).toEqual([2, 0]);
    expect(await names(NOW)).toEqual(['Coffee', 'Oats']);
  });

  it('keeps an unknown macro unknown', async () => {
    await logUsual('breakfast', NOW, NOW);
    const coffee = (await listFoodLogsForDay(NOW)).find((l) => l.displayName === 'Coffee')!;
    expect(coffee.protein).toBeNull();
  });

  it('adds only what is missing, and nothing on top of a different meal', async () => {
    await eat('Coffee', daysAgo(0));
    expect((await logUsual('breakfast', NOW, NOW)).logged).toBe(1);
    await eat('Pancakes', daysAgo(5));
    expect((await logUsual('breakfast', daysAgo(5), NOW)).logged).toBe(0);
  });

  it('logs nothing from a notification during a fast', async () => {
    await setSetting('fast', JSON.stringify({ startedAt: Date.now() - 3_600_000, hours: 16 }));
    expect((await logUsualFromOutside('breakfast', NOW)).message).toMatch(/fasting/);
    expect(await names(NOW)).toEqual([]);
  });
});

it('has no usual on a new install', async () => {
  expect(await getUsuals(NOW)).toEqual({});
});

describe('copyYesterday', () => {
  it('fills the empty slots and leaves the logged one alone', async () => {
    await eat('Oats', daysAgo(1));
    await eat('Wrap', daysAgo(1, 13), 'lunch');
    await eat('Eggs', daysAgo(0));
    expect((await copyYesterday(NOW, null, NOW)).logged).toBe(1);
    expect(await names(NOW)).toEqual(['Eggs', 'Wrap']);
  });
});

describe('snaps', () => {
  it('keeps both of two quick photos, and counts neither as food', async () => {
    const [a] = await Promise.all([
      addSnap({ photoUri: 'file:///a.jpg', meal: 'lunch', takenAt: 1 }),
      addSnap({ photoUri: 'file:///b.jpg', meal: 'lunch', takenAt: 2 }),
    ]);
    expect(await listSnaps()).toHaveLength(2);
    expect(await names(NOW)).toEqual([]);
    await removeSnap(a.id);
    expect((await listSnaps()).map((s) => s.takenAt)).toEqual([2]);
  });
});
