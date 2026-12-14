/**
 * Writes a food diary from Cronometer or MyFitnessPal into food_logs.
 *
 * Each entry keeps the name the file used (there is no food behind it here)
 * and its nutrition as given; unknown macros stay unknown. Running the same
 * file twice adds nothing the second time: an entry already in the log on
 * that day, in that meal, with that name and calories, is left alone.
 */
import { and, gte, lt } from 'drizzle-orm';
import { db } from './client';
import { insertFoodLog } from './food-queries';
import { foodLogs } from './schema';
import type { ImportedFoodLog } from '@/lib/import/food-diary';
import { mealTimestamp } from '@/lib/meal-time';

export type FoodImportOutcome = { added: number; duplicatesSkipped: number; days: number };

function whenOf(log: ImportedFoodLog): Date {
  const [y, m, d] = log.date.split('-').map(Number);
  if (log.time) {
    const [hh, mm] = log.time.split(':').map(Number);
    return new Date(y, m - 1, d, hh, mm);
  }
  // No time in the file: the meal's usual time that day.
  return mealTimestamp(log.meal, new Date(y, m - 1, d, 12));
}

const sameKey = (name: string, meal: string, calories: number, day: string) =>
  `${day}|${meal}|${name.toLowerCase()}|${Math.round(calories)}`;

export async function importFoodLogs(logs: ImportedFoodLog[], source: string): Promise<FoodImportOutcome> {
  if (logs.length === 0) return { added: 0, duplicatesSkipped: 0, days: 0 };
  const days = [...new Set(logs.map((l) => l.date))].sort();
  const [y0, m0, d0] = days[0].split('-').map(Number);
  const [y1, m1, d1] = days[days.length - 1].split('-').map(Number);
  const existing = await db
    .select({ name: foodLogs.customName, meal: foodLogs.mealType, calories: foodLogs.calories, at: foodLogs.loggedAt })
    .from(foodLogs)
    .where(and(gte(foodLogs.loggedAt, new Date(y0, m0 - 1, d0)), lt(foodLogs.loggedAt, new Date(y1, m1 - 1, d1 + 1))));
  const seen = new Set(
    existing
      .filter((e) => e.name)
      .map((e) => {
        const at = e.at instanceof Date ? e.at : new Date(Number(e.at) * 1000);
        const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
        return sameKey(e.name as string, e.meal, e.calories ?? 0, day);
      })
  );

  let added = 0;
  let duplicatesSkipped = 0;
  for (const log of logs) {
    const key = sameKey(log.name, log.meal, log.calories, log.date);
    if (seen.has(key)) {
      duplicatesSkipped++;
      continue;
    }
    seen.add(key);
    await insertFoodLog({
      foodId: null,
      customName: log.name,
      mealType: log.meal,
      loggedAt: whenOf(log),
      servings: 1,
      servingSize: null,
      servingUnit: log.amount,
      calories: log.calories,
      protein: log.protein,
      fat: log.fat,
      carb: log.carb,
      notes: `Imported from ${source}`,
      mirror: false,
    });
    added++;
  }
  return { added, duplicatesSkipped, days: days.length };
}
