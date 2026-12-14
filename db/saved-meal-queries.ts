import { newId } from './id';
import { insertFoodLog } from './food-queries';
import { getSetting, setSetting } from './settings-store';
import type { MealType } from './schema';
import { cleanMealName, parseSavedMeals, scaleItem, type SavedMeal, type SavedMealItem } from '@/lib/saved-meals';

const KEY = 'saved_meals';

export async function listSavedMeals(): Promise<SavedMeal[]> {
  return parseSavedMeals(await getSetting(KEY)).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getSavedMeal(id: string): Promise<SavedMeal | null> {
  return (await listSavedMeals()).find((m) => m.id === id) ?? null;
}

export async function saveMeal(name: string, items: SavedMealItem[]): Promise<SavedMeal> {
  const clean = cleanMealName(name);
  if (!clean) throw new Error('Give the meal a name.');
  if (items.length === 0) throw new Error('There is nothing in this meal to save.');
  const all = parseSavedMeals(await getSetting(KEY));
  const meal: SavedMeal = { id: newId('sm'), name: clean, createdAt: Date.now(), items };
  await setSetting(KEY, JSON.stringify([...all, meal]));
  return meal;
}

export async function deleteSavedMeal(id: string): Promise<void> {
  const all = parseSavedMeals(await getSetting(KEY));
  await setSetting(KEY, JSON.stringify(all.filter((m) => m.id !== id)));
}

/** Logs the chosen items of a meal, each at `factor` times its saved amount. */
export async function logSavedMeal(
  meal: SavedMeal,
  opts: { itemKeys: ReadonlySet<string>; factor: number; mealType: MealType; loggedAt?: Date }
): Promise<number> {
  const chosen = meal.items.filter((i) => opts.itemKeys.has(i.key));
  for (const raw of chosen) {
    const i = scaleItem(raw, opts.factor);
    await insertFoodLog({
      foodId: i.foodId,
      // Named on the log when there is no food behind it (an AI meal), so
      // the day still says what it was.
      customName: i.foodId ? null : i.name,
      mealType: opts.mealType,
      loggedAt: opts.loggedAt,
      servings: i.servings,
      servingSize: i.servingSize,
      servingUnit: i.servingUnit,
      calories: i.calories,
      protein: i.protein,
      fat: i.fat,
      carb: i.carb,
    });
  }
  return chosen.length;
}
