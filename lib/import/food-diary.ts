/**
 * Reading a food diary out of Cronometer or MyFitnessPal.
 *
 * - Cronometer: Settings → Account → Export Data → "Food & Recipe Entries"
 *   (servings.csv): one row per food, with day, time, group and nutrition.
 * - MyFitnessPal: Settings → Export data → "Nutrition Summary": one row per
 *   meal per day, with that meal's totals. MyFitnessPal does not export the
 *   individual foods, so each meal comes in as one entry ("MyFitnessPal
 *   breakfast") with its totals — the day's numbers are right, the foods
 *   inside are not known.
 *
 * Same rules as the workout importer: a value that cannot be read is null
 * (unknown), never 0, and a row that cannot be read is reported.
 *
 * Pure.
 */
import { parseCsv, toIsoDay } from './parse';

export type FoodMeal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type ImportedFoodLog = {
  /** Local calendar day, `YYYY-MM-DD`. */
  date: string;
  /** "HH:MM" when the file gave a time. */
  time: string | null;
  meal: FoodMeal;
  name: string;
  /** The amount as the file wrote it ("2 large", "150 g"). */
  amount: string | null;
  calories: number;
  protein: number | null;
  fat: number | null;
  carb: number | null;
};

export type FoodDiaryReport = {
  logs: ImportedFoodLog[];
  skipped: { row: number; reason: string }[];
  format: 'cronometer' | 'myfitnesspal';
};

export type FoodDiaryResult = FoodDiaryReport | { error: string };

function headerIndex(header: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  header.forEach((h, i) => {
    const key = h
      .trim()
      .toLowerCase()
      .replace(/\(([^)]*)\)/g, ' $1')
      .trim()
      .replace(/[\s_]+/g, '_');
    if (key && !(key in out)) out[key] = i;
  });
  return out;
}

const cell = (cols: string[], idx: Record<string, number>, ...names: string[]) => {
  for (const n of names) {
    const i = idx[n];
    if (i != null && cols[i] != null && cols[i].trim() !== '') return cols[i].trim();
  }
  return undefined;
};

const num = (v: string | undefined): number | null => {
  if (v == null) return null;
  const n = Number(v.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

/** The meal a group or meal name belongs to. Anything else is a snack. */
export function mealOf(raw: string | undefined): FoodMeal {
  const t = (raw ?? '').toLowerCase();
  if (t.includes('breakfast')) return 'breakfast';
  if (t.includes('lunch')) return 'lunch';
  if (t.includes('dinner') || t.includes('supper')) return 'dinner';
  return 'snack';
}

function hhmm(raw: string | undefined): string | null {
  const m = raw?.match(/(\d{1,2}):(\d{2})(?:\s*([ap])\.?m\.?)?/i);
  if (!m) return null;
  let h = Number(m[1]);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return h < 24 ? `${String(h).padStart(2, '0')}:${m[2]}` : null;
}

export function looksLikeFoodDiary(text: string): boolean {
  const first = text.replace(/^﻿/, '').split('\n')[0]?.toLowerCase() ?? '';
  return (first.includes('food name') && first.includes('energy')) || (first.includes('meal') && first.includes('calories') && first.includes('protein'));
}

export function parseFoodDiary(text: string): FoodDiaryResult {
  const rows = parseCsv(text);
  if (rows.length < 2) return { error: 'That file has no rows under its header.' };
  const idx = headerIndex(rows[0]);
  const cronometer = 'food_name' in idx && ('energy_kcal' in idx || 'energy' in idx);
  const mfp = 'meal' in idx && 'calories' in idx;
  if (!cronometer && !mfp) {
    return {
      error:
        'That does not look like a Cronometer or MyFitnessPal food export. Use Cronometer\'s "Food & Recipe Entries" or MyFitnessPal\'s "Nutrition Summary".',
    };
  }

  const logs: ImportedFoodLog[] = [];
  const skipped: { row: number; reason: string }[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const rawDate = cell(cols, idx, 'day', 'date');
    const date = toIsoDay(rawDate);
    if (!date) {
      skipped.push({ row: r + 1, reason: rawDate ? `unreadable date "${rawDate}"` : 'no date' });
      continue;
    }
    const calories = num(cell(cols, idx, 'energy_kcal', 'energy', 'calories'));
    if (calories == null) {
      skipped.push({ row: r + 1, reason: 'no calories' });
      continue;
    }
    const mealRaw = cronometer ? cell(cols, idx, 'group') : cell(cols, idx, 'meal');
    const meal = mealOf(mealRaw);
    const name = cronometer
      ? cell(cols, idx, 'food_name')
      : `MyFitnessPal ${mealRaw?.toLowerCase() ?? meal}`;
    if (!name) {
      skipped.push({ row: r + 1, reason: 'no food name' });
      continue;
    }
    logs.push({
      date,
      time: hhmm(cell(cols, idx, 'time')),
      meal,
      name,
      amount: cronometer ? cell(cols, idx, 'amount') ?? null : null,
      calories,
      protein: num(cell(cols, idx, 'protein_g', 'protein')),
      fat: num(cell(cols, idx, 'fat_g', 'fat')),
      carb: num(cell(cols, idx, 'carbs_g', 'carbohydrates_g', 'carbs', 'carbohydrates')),
    });
  }
  if (logs.length === 0) return { error: 'No rows in that file could be read as food.' };
  return { logs, skipped, format: cronometer ? 'cronometer' : 'myfitnesspal' };
}
