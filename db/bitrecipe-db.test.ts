import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from './schema';

/** A bitrecipe recipe saved into bitfit: logged by the serving, and replaced (not doubled) when saved again. */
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
vi.mock('@/lib/family', () => ({ family: {} }));
vi.mock('@/lib/ai-gemini-first', () => ({}));

const { saveBitrecipeFood, importedBitrecipeIds } = await import('./bitrecipe-queries');
const { recipeFromRow } = await import('@/lib/bitrecipe');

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

const recipe = recipeFromRow({
  id: 'r1',
  modified: 1,
  data: { title: 'Chili', servings: 4, ingredients: [{ qty: 500, unit: 'g', item: 'ground beef' }, { qty: 1, unit: 'can', item: 'beans' }] },
})!;

describe('saveBitrecipeFood', () => {
  it('saves a per-serving recipe with its ingredients', async () => {
    const food = await saveBitrecipeFood(recipe, { calories: 450, protein: 32, carbs: 30, fat: 20, fiber: 8, sugar: 6, sodium: 700, note: null });
    expect(food).toMatchObject({ id: 'bitrecipe-r1', name: 'Chili', source: 'recipe', nutritionBasis: 'per_serving', description: '500 g ground beef\n1 can beans' });
    expect(JSON.parse(food.nutrients)).toMatchObject({ calories: 450, protein: 32, carb: 30, fat: 20, sodium: 700 });
    expect([...(await importedBitrecipeIds())]).toEqual(['r1']);
  });

  it('replaces its earlier copy when saved again', async () => {
    await saveBitrecipeFood(recipe, { calories: 450, protein: null, carbs: null, fat: null, fiber: null, sugar: null, sodium: null, note: null });
    await saveBitrecipeFood(recipe, { calories: 480, protein: 35, carbs: null, fat: null, fiber: null, sugar: null, sodium: null, note: null });
    const rows = sqlite.prepare("select nutrients from foods where id = 'bitrecipe-r1'").all() as { nutrients: string }[];
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0].nutrients).calories).toBe(480);
  });
});
