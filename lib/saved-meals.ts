/**
 * Saved meals: a group of foods logged together ("my usual breakfast"),
 * logged again in one tap.
 *
 * A saved meal is a snapshot of the logs it was saved from — name, amount and
 * nutrition as logged — not a live link to the foods. A food edited or deleted
 * later does not quietly change a meal you rely on. Unknown macros stay
 * unknown (null), never zero.
 *
 * Kept in the settings table as JSON, so it exports, backs up and restores
 * with everything else.
 *
 * Pure.
 */
export type SavedMealItem = {
  key: string;
  foodId: string | null;
  name: string;
  servings: number;
  servingSize: number | null;
  servingUnit: string | null;
  calories: number;
  protein: number | null;
  fat: number | null;
  carb: number | null;
};

export type SavedMeal = { id: string; name: string; createdAt: number; items: SavedMealItem[] };

export const MAX_MEAL_NAME = 40;

type LogLike = {
  id: string;
  foodId: string | null;
  displayName: string;
  servings: number;
  servingSize: number | null;
  servingUnit: string | null;
  calories: number | null;
  protein: number | null;
  fat: number | null;
  carb: number | null;
};

export function itemFromLog(log: LogLike): SavedMealItem {
  return {
    key: log.id,
    foodId: log.foodId,
    name: log.displayName,
    servings: log.servings,
    servingSize: log.servingSize,
    servingUnit: log.servingUnit,
    calories: log.calories ?? 0,
    protein: log.protein,
    fat: log.fat,
    carb: log.carb,
  };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Saved meals from the setting; anything malformed is skipped, not fatal. */
export function parseSavedMeals(raw: string | null | undefined): SavedMeal[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.flatMap((m): SavedMeal[] => {
      if (!m || typeof m.id !== 'string' || typeof m.name !== 'string' || !Array.isArray(m.items)) return [];
      const items = (m.items as Record<string, unknown>[]).flatMap((it): SavedMealItem[] => {
        const servings = num(it?.servings);
        const calories = num(it?.calories);
        // An item whose calories can't be read is dropped, never logged as 0 kcal.
        if (!it || typeof it.name !== 'string' || servings == null || servings <= 0 || calories == null || calories < 0) return [];
        return [
          {
            key: typeof it.key === 'string' ? it.key : `${m.id}-${it.name}`,
            foodId: typeof it.foodId === 'string' ? it.foodId : null,
            name: it.name,
            servings,
            servingSize: num(it.servingSize),
            servingUnit: typeof it.servingUnit === 'string' ? it.servingUnit : null,
            calories,
            protein: num(it.protein),
            fat: num(it.fat),
            carb: num(it.carb),
          },
        ];
      });
      return items.length ? [{ id: m.id, name: m.name, createdAt: num(m.createdAt) ?? 0, items }] : [];
    });
  } catch {
    return [];
  }
}

/** One item at `factor` times its saved amount. */
export function scaleItem(item: SavedMealItem, factor: number): SavedMealItem {
  const f = Number.isFinite(factor) && factor > 0 ? factor : 0;
  const s = (v: number | null) => (v == null ? null : v * f);
  return { ...item, servings: item.servings * f, calories: item.calories * f, protein: s(item.protein), fat: s(item.fat), carb: s(item.carb) };
}

/** Totals for the chosen items; a macro unknown on any item makes that total a floor. */
export function mealTotals(items: readonly SavedMealItem[]) {
  const sum = (k: 'protein' | 'fat' | 'carb') =>
    items.some((i) => i[k] != null) ? items.reduce((n, i) => n + (i[k] ?? 0), 0) : null;
  return {
    calories: items.reduce((n, i) => n + i.calories, 0),
    protein: sum('protein'),
    fat: sum('fat'),
    carb: sum('carb'),
    partial: items.some((i) => i.protein == null || i.fat == null || i.carb == null),
  };
}

export function cleanMealName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_MEAL_NAME);
}
