/**
 * Recipes saved in bitrecipe, read into bitfit.
 *
 * bitrecipe syncs each saved recipe to the same 128bit account bitfit signs
 * in to, as a row of `bitrecipe_items` (kind "recipe", the recipe as JSON).
 * Row-level security keeps each account to its own rows.
 *
 * Nutrition: bitrecipe can estimate it per serving and keeps the estimate on
 * the recipe with a fingerprint of the ingredients it was made from. bitfit
 * uses that estimate when the fingerprint still matches; when the recipe has
 * changed since, or was never estimated, it asks Gemini first (then the
 * coach's AI). Either way the numbers land on an editable form before
 * anything is saved, and they are labelled as estimates.
 *
 * Pure.
 */
export type BitrecipeIngredient = {
  qty: number | null;
  qty2?: number | null;
  unit: string;
  item: string;
  prep?: string;
  loose?: string;
};

export type BitrecipeNutrition = {
  calories: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
  sugar: number | null;
  sodium: number | null;
  note: string | null;
};

export type BitRecipe = {
  id: string;
  title: string;
  servings: number;
  servingsLabel: string;
  ingredients: BitrecipeIngredient[];
  /** bitrecipe's own estimate, when it has one. */
  nutrition: BitrecipeNutrition | null;
  /** The estimate was made before the ingredients last changed. */
  nutritionStale: boolean;
  sourceUrl: string | null;
  modified: number;
};

/**
 * The same fingerprint bitrecipe stores with its estimate (app/js/app.js
 * sigOf): FNV-1a over the servings and each ingredient's amount, unit and
 * name. Equal means the estimate still describes this recipe.
 */
export function recipeSig(servings: unknown, ingredients: readonly { qty?: unknown; unit?: unknown; item?: unknown }[]): string {
  let h = 0x811c9dc5;
  const str = JSON.stringify([servings, ingredients.map((i) => [i.qty, i.unit, i.item])]);
  for (let k = 0; k < str.length; k++) {
    h ^= str.charCodeAt(k);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One `bitrecipe_items` row; null for anything that is not a usable recipe. */
export function recipeFromRow(row: { id?: unknown; data?: unknown; modified?: unknown }): BitRecipe | null {
  const d = row.data as Record<string, unknown> | null;
  if (!d || typeof d !== 'object') return null;
  const title = typeof d.title === 'string' ? d.title.trim() : '';
  const rawIngredients = Array.isArray(d.ingredients) ? (d.ingredients as Record<string, unknown>[]) : [];
  if (!title || rawIngredients.length === 0) return null;
  const ingredients: BitrecipeIngredient[] = rawIngredients
    .filter((i) => i && typeof i.item === 'string')
    .map((i) => ({
      qty: n(i.qty),
      qty2: n(i.qty2),
      unit: typeof i.unit === 'string' ? i.unit : '',
      item: i.item as string,
      prep: typeof i.prep === 'string' ? i.prep : undefined,
      loose: typeof i.loose === 'string' ? i.loose : undefined,
    }));
  const servings = n(d.servings) && (d.servings as number) > 0 ? (d.servings as number) : 1;
  const nut = d.nutrition as Record<string, unknown> | null | undefined;
  const calories = nut ? n(nut.calories) : null;
  const nutrition: BitrecipeNutrition | null =
    nut && calories != null
      ? {
          calories,
          protein: n(nut.protein),
          carbs: n(nut.carbs),
          fat: n(nut.fat),
          fiber: n(nut.fiber),
          sugar: n(nut.sugar),
          sodium: n(nut.sodium),
          note: typeof nut.note === 'string' && nut.note.trim() ? nut.note.trim() : null,
        }
      : null;
  const source = d.source as Record<string, unknown> | undefined;
  return {
    id: String(row.id ?? d.id ?? ''),
    title,
    servings,
    servingsLabel: typeof d.servingsLabel === 'string' && d.servingsLabel.trim() ? d.servingsLabel.trim() : 'servings',
    ingredients,
    nutrition,
    nutritionStale: !!nutrition && typeof nut?.sig === 'string' && nut.sig !== recipeSig(d.servings, rawIngredients),
    sourceUrl: typeof source?.url === 'string' && source.url ? source.url : null,
    modified: n(row.modified) ?? 0,
  };
}

const fmt = (q: number) => String(Math.round(q * 100) / 100);

/** "2¼ cup flour, softened" — as written, for the list and the AI prompt. */
export function ingredientText(i: BitrecipeIngredient): string {
  if (i.loose) return `${i.loose} ${i.item}`.trim();
  const amount = i.qty == null ? '' : `${fmt(i.qty)}${i.qty2 != null ? `–${fmt(i.qty2)}` : ''}`;
  return [amount, i.unit, i.item].filter(Boolean).join(' ') + (i.prep ? `, ${i.prep}` : '');
}

export const NUTRITION_SYSTEM = `You are a nutrition estimator. Estimate nutrition PER SERVING for the recipe, using typical values for each ingredient and the given number of servings. Ingredients without amounts: assume a typical amount. Calories in kcal; protein, carbs, fat, fiber and sugar in grams; sodium in mg. Round sensibly. In "note", say in one short sentence what the estimate assumes.
Reply with JSON only:
{"calories":0,"protein":0,"carbs":0,"fat":0,"fiber":0,"sugar":0,"sodium":0,"note":"…"}`;

export function nutritionPrompt(r: BitRecipe): string {
  return `Recipe: ${r.title}\nServings: ${r.servings} ${r.servingsLabel}\nIngredients:\n${r.ingredients.map((i) => `- ${ingredientText(i)}`).join('\n')}`;
}

/** A model's reply, or null when it is not a usable estimate. */
export function parseNutrition(text: string): BitrecipeNutrition | null {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const d = JSON.parse(text.slice(a, b + 1)) as Record<string, unknown>;
    const num = (v: unknown) => {
      const x = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
      return Number.isFinite(x) && x >= 0 ? Math.round(x * 10) / 10 : null;
    };
    const calories = num(d.calories);
    if (calories == null || calories <= 0 || calories > 5000) return null;
    return {
      calories,
      protein: num(d.protein),
      carbs: num(d.carbs),
      fat: num(d.fat),
      fiber: num(d.fiber),
      sugar: num(d.sugar),
      sodium: num(d.sodium),
      note: typeof d.note === 'string' && d.note.trim() ? d.note.trim().slice(0, 200) : null,
    };
  } catch {
    return null;
  }
}

/** The bitfit food id for a bitrecipe recipe, so bringing it in again updates it. */
export const bitfitFoodId = (recipeId: string) => `bitrecipe-${recipeId}`;
