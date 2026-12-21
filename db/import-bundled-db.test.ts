import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DATA_MANIFEST } from './data-manifest';
import * as schema from './schema';

/**
 * The first-launch import of the bundled catalogue, run for real: the ~20 MB
 * foods.json into an SQLite file on disk, so commit costs are paid the way a
 * phone pays them. It now runs in one transaction with bigger batches and
 * yields between them; these tests hold it to the old behaviour — every row,
 * the user's own rows kept, the checksums written — and add the new promise:
 * a failure part way leaves the catalogue as it was.
 */
const dir = mkdtempSync(join(tmpdir(), 'import-bench-'));
const sqlite = new DatabaseSync(join(dir, 'test.db'));
let failFoodInsertsAfter: number | null = null;
let foodInserts = 0;
const proxy = drizzle(
  async (query, params, method) => {
    if (/^insert into "foods"/.test(query)) {
      foodInserts++;
      if (failFoodInsertsAfter != null && foodInserts > failFoodInsertsAfter) throw new Error('disk full');
    }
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
vi.mock('@/lib/widget-refresh', () => ({ widgetsChanged: () => undefined }));
vi.mock('@/lib/health/mirror', () => ({}));
vi.mock('./client', () => ({ db: proxy, sqlite: { execSync: (s: string) => sqlite.exec(s) } }));

const { importBundledData, needsImport, getCounts, ensureIndexes } = await import('./import');
const { searchFoods } = await import('./food-queries');

const migrations = readdirSync(join(__dirname, '..', 'drizzle'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(__dirname, '..', 'drizzle', f), 'utf8'));

beforeEach(() => {
  failFoodInsertsAfter = null;
  foodInserts = 0;
  for (const t of sqlite.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all()) {
    sqlite.exec(`drop table if exists "${(t as { name: string }).name}"`);
  }
  for (const m of migrations) for (const s of m.split('--> statement-breakpoint')) if (s.trim()) sqlite.exec(s);
});

afterAll(() => {
  sqlite.close();
  rmSync(dir, { recursive: true, force: true });
});

const count = (table: string, where = '1') =>
  (sqlite.prepare(`select count(*) as n from ${table} where ${where}`).get() as { n: number }).n;

describe('importBundledData', () => {
  it('imports the whole catalogue in one go, keeps your own rows, and skips next time', async () => {
    sqlite.exec(`insert into foods (id, name, source) values ('mine', 'My protein oats', 'custom')`);
    sqlite.exec(`insert into exercises (id, name, category) values ('my-ex', 'Landmine twist', 'custom')`);
    const phases: string[] = [];
    const t = performance.now();
    const result = await importBundledData((p) => phases.push(p.phase));
    const ms = performance.now() - t;
    console.log(`[bench] first-launch import of ${DATA_MANIFEST.foods.count} foods + ${DATA_MANIFEST.exercises.count} exercises: ${ms.toFixed(0)} ms`);

    expect(result).toEqual({ skipped: false, exerciseCount: DATA_MANIFEST.exercises.count, foodCount: DATA_MANIFEST.foods.count });
    expect(await getCounts()).toEqual({ exercises: DATA_MANIFEST.exercises.count, foods: DATA_MANIFEST.foods.count });
    expect(count('foods', "id = 'mine'")).toBe(1);
    expect(count('exercises', "id = 'my-ex'")).toBe(1);
    // Progress still arrives, start to finish.
    expect(phases[0]).toBe('checking');
    expect(phases.filter((p) => p === 'foods').length).toBeGreaterThan(5);
    expect(phases.at(-1)).toBe('done');
    // Nested values survive the bigger batches.
    const egg = sqlite.prepare("select nutrients, portions from foods where portions is not null limit 1").get() as { nutrients: string; portions: string };
    expect(JSON.parse(egg.nutrients)).toBeTypeOf('object');
    expect(Array.isArray(JSON.parse(egg.portions))).toBe(true);

    expect(await needsImport()).toBe(false);
    expect((await importBundledData()).skipped).toBe(true);
  });

  it('leaves the catalogue as it was when the import fails part way', async () => {
    await importBundledData();
    const before = count('foods');
    // Pretend the bundle changed, then fail half way through the foods.
    sqlite.exec(`update meta set value = 'old' where key = 'foods_checksum'`);
    failFoodInsertsAfter = 10;
    foodInserts = 0;
    await expect(importBundledData()).rejects.toThrow();
    expect(count('foods')).toBe(before);
    expect(count('exercises')).toBe(DATA_MANIFEST.exercises.count);
    // Nothing claims the failed import finished, so the next launch tries again.
    expect(await needsImport()).toBe(true);
    failFoodInsertsAfter = null;
    expect((await importBundledData()).skipped).toBe(false);
    expect(await needsImport()).toBe(false);
  });

  it('searches the imported catalogue without re-reading every name per keystroke, and still sees changes', async () => {
    await importBundledData();
    ensureIndexes();
    const names = async (q: string) => (await searchFoods(q, 5)).map((f) => f.name);
    await names('egg'); // builds the index once
    const t = performance.now();
    for (const q of ['e', 'eg', 'egg', 'egg l', 'egg la', 'egg large']) await names(q);
    console.log(`[bench] searchFoods over ${DATA_MANIFEST.foods.count} foods: ${((performance.now() - t) / 6).toFixed(1)} ms per keystroke`);

    // A rename through this connection (a different length: the catalogue key
    // is a count and a sum of name lengths, which a same-length rename slips by)…
    sqlite.exec(`update foods set name = 'Zorbleberries raw' where id = (select id from foods where name like 'Blueberries, raw%' limit 1)`);
    expect(await names('zorbleberries')).toEqual(['Zorbleberries raw']);
    // …and one committed by another connection, the way a background task would.
    const other = new DatabaseSync(join(dir, 'test.db'));
    other.exec(`update foods set name = 'Quuxfruit, raw' where name = 'Zorbleberries raw'`);
    other.close();
    expect(await names('quuxfruit')).toEqual(['Quuxfruit, raw']);
    expect(await names('zorbleberries')).toEqual([]);
  });
});
