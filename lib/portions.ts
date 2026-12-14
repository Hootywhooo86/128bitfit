/**
 * Logging a food by the portion people actually eat: "1 egg", "1 cup",
 * "1 tbsp", or plain grams, instead of multiples of 100 g.
 *
 * Portions come from USDA (foods.portions). A portion is only offered for
 * foods whose nutrition is per 100 g of weight, because a gram weight is what
 * turns "1 large" into nutrition. A branded food with a per-serving label
 * keeps its own serving.
 *
 * A log records what was picked: `servings` is how many, `servingSize` the
 * grams in one, and `servingUnit` says which ("g · 1 egg"). Editing the log
 * later scales by that same size, so the numbers stay right.
 *
 * Pure.
 */
import type { Food } from '@/db/schema';

export type Portion = { label: string; grams: number };

export type PortionChoice = {
  key: string;
  label: string;
  /** Grams in one; null for the food's own serving. */
  grams: number | null;
};

export const GRAMS_KEY = 'g';

export function parsePortions(raw: string | null | undefined): Portion[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter(
      (p): p is Portion =>
        p && typeof p.label === 'string' && p.label.trim() !== '' && typeof p.grams === 'number' && p.grams > 0
    );
  } catch {
    return [];
  }
}

type FoodLike = Pick<Food, 'servingSize' | 'servingUnit' | 'nutritionBasis' | 'portions'>;

/** Portions only make sense where nutrition is per 100 g of weight. */
function byWeight(food: FoodLike): boolean {
  const unit = (food.servingUnit ?? 'g').toLowerCase();
  return (food.nutritionBasis ?? 'per_100g') === 'per_100g' && ['g', 'gram', 'grams', 'ml'].includes(unit);
}

const own = (food: FoodLike) =>
  food.servingUnit ? `${food.servingSize ?? ''} ${food.servingUnit}`.trim() : 'serving';

/**
 * What the portion chips offer: the food's own serving first (named by its
 * USDA portion when the weights match, so "1 egg (50 g)" rather than "50 g"),
 * then the other USDA portions, then grams.
 */
export function portionChoices(food: FoodLike): PortionChoice[] {
  if (!byWeight(food)) return [{ key: 'own', label: own(food), grams: null }];
  const portions = parsePortions(food.portions);
  const size = food.servingSize ?? 100;
  const match = portions.find((p) => Math.abs(p.grams - size) < 0.5);
  const out: PortionChoice[] = [
    { key: 'own', label: match ? `${match.label} (${fmtGrams(size)})` : own(food), grams: null },
  ];
  for (const p of portions) {
    if (p === match) continue;
    out.push({ key: `p:${p.label}`, label: `${p.label} (${fmtGrams(p.grams)})`, grams: p.grams });
  }
  out.push({ key: GRAMS_KEY, label: 'grams', grams: 1 });
  return out;
}

function fmtGrams(g: number): string {
  return `${Math.round(g * 10) / 10} g`;
}

/** What to store on the log for `count` of a choice. */
export function logServing(
  food: FoodLike,
  choice: PortionChoice,
  count: number
): { servings: number; servingSize: number | null; servingUnit: string | null } {
  if (choice.grams == null) return { servings: count, servingSize: food.servingSize, servingUnit: food.servingUnit };
  if (choice.key === GRAMS_KEY) return { servings: count, servingSize: 1, servingUnit: 'g' };
  const label = choice.label.replace(/\s*\([^)]*\)$/, '');
  return { servings: count, servingSize: choice.grams, servingUnit: `g · ${label}` };
}

/**
 * The food as one logged serving: its nutrition basis, scaled to the log's own
 * serving size. Nutrition helpers take this and a count, whatever the portion.
 */
export function asLogged<T extends FoodLike>(food: T, servingSize: number | null): T {
  if (servingSize == null || !(servingSize > 0)) return food;
  return { ...food, servingSize };
}

/** Where the count starts and how far +/- moves it for a choice. */
export function countDefaults(choice: PortionChoice): { start: number; step: number } {
  return choice.key === GRAMS_KEY ? { start: 100, step: 10 } : { start: 1, step: choice.grams == null ? 0.25 : 0.5 };
}
