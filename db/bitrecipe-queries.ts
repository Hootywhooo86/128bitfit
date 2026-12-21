import { eq, like } from 'drizzle-orm';
import { db } from './client';
import { insertCustomFood } from './barcode-queries';
import { foods, type Food } from './schema';
import { askGeminiFirst } from '@/lib/ai-gemini-first';
import {
  bitfitFoodId,
  ingredientText,
  NUTRITION_SYSTEM,
  nutritionPrompt,
  parseNutrition,
  recipeFromRow,
  type BitRecipe,
  type BitrecipeNutrition,
} from '@/lib/bitrecipe';
import { family } from '@/lib/family';
import {
  addRecipesToGrocery,
  parseGrocery,
  parsePlan,
  type PlanDays,
  type ServingNutrition,
} from '@/lib/meal-plan';

/** The last list fetched, so opening one recipe needs no second download. */
const lastFetched = new Map<string, BitRecipe>();

/** Every recipe saved in bitrecipe on this 128bit account, newest change first. Needs a connection. */
export async function fetchBitrecipes(): Promise<BitRecipe[]> {
  const rows = await family.select<{ id: string; data: unknown; modified: number }>(
    'bitrecipe_items',
    'kind=eq.recipe&deleted=eq.false&select=id,data,modified&order=modified.desc&limit=500'
  );
  const list = rows.map(recipeFromRow).filter((r): r is BitRecipe => !!r);
  lastFetched.clear();
  for (const r of list) lastFetched.set(r.id, r);
  return list;
}

export async function getBitrecipe(id: string): Promise<BitRecipe | null> {
  if (!lastFetched.has(id)) await fetchBitrecipes();
  return lastFetched.get(id) ?? null;
}

/** Ids of bitrecipe recipes already brought into bitfit. */
export async function importedBitrecipeIds(): Promise<Set<string>> {
  const rows = await db.select({ id: foods.id }).from(foods).where(like(foods.id, 'bitrecipe-%'));
  return new Set(rows.map((r) => r.id.slice('bitrecipe-'.length)));
}

export type EstimateOutcome =
  | { ok: true; nutrition: BitrecipeNutrition; provider: string }
  | { ok: false; message: string };

/** Nutrition per serving from Gemini first, then the coach's AI. */
export async function estimateBitrecipe(r: BitRecipe, signal?: AbortSignal): Promise<EstimateOutcome> {
  const res = await askGeminiFirst(
    [
      { role: 'system', content: NUTRITION_SYSTEM },
      { role: 'user', content: nutritionPrompt(r) },
    ],
    parseNutrition,
    'a nutrition estimate',
    signal
  );
  if (res.ok) return { ok: true, nutrition: res.value, provider: res.provider };
  return {
    ok: false,
    message: res.noKey
      ? 'No AI key set. Add a Gemini key (Train → Pick today\'s workout) or a coach key in Settings → AI, or type the numbers in.'
      : `No estimate: ${res.failures.join('; ')}. Type the numbers in instead.`,
  };
}

/**
 * Saves the recipe as a bitfit recipe, logged by the serving. The same
 * recipe brought in again replaces its earlier copy under the same id, so
 * days it was logged on still point at it.
 */
export async function saveBitrecipeFood(r: BitRecipe, n: BitrecipeNutrition): Promise<Food> {
  const id = bitfitFoodId(r.id);
  await db.delete(foods).where(eq(foods.id, id));
  return insertCustomFood(
    {
      name: r.title,
      source: 'recipe',
      brand: 'bitrecipe',
      description: r.ingredients.map(ingredientText).join('\n'),
      servingSize: 1,
      servingUnit: 'serving',
      nutritionBasis: 'per_serving',
      calories: n.calories,
      protein: n.protein,
      fat: n.fat,
      carb: n.carbs,
      fiber: n.fiber,
      sugars: n.sugar,
      sodium: n.sodium,
    },
    id
  );
}

/** The meal plan from bitrecipe's profile on this 128bit account. Needs a connection. */
export async function fetchMealPlan(): Promise<PlanDays> {
  const rows = await family.select<{ data: unknown }>('bitrecipe_items', 'kind=eq.profile&id=eq.me&deleted=eq.false&select=data&limit=1');
  return parsePlan(rows[0]?.data ?? null);
}

/**
 * Adds these recipes to bitrecipe's grocery list — the one write bitfit makes
 * to the account. Reads the list first so nothing on it is lost, then pushes
 * it back stamped now, which is how bitrecipe itself saves an edit.
 */
export async function addToBitrecipeGrocery(recipes: readonly Pick<BitRecipe, 'id' | 'servings'>[]): Promise<number> {
  const rows = await family.select<{ data: unknown }>('bitrecipe_items', 'kind=eq.grocery&id=eq.list&deleted=eq.false&select=data&limit=1');
  const { list, added } = addRecipesToGrocery(parseGrocery(rows[0]?.data ?? null), recipes);
  if (added === 0) return 0;
  await family.rpc('bitrecipe_push', {
    items: [{ kind: 'grocery', id: 'list', data: list, deleted: false, modified: Date.now() }],
  });
  return added;
}

/** Per-serving nutrition bitfit can count: an imported recipe's own, else bitrecipe's current estimate. */
export async function servingNutrition(recipes: readonly BitRecipe[]): Promise<Map<string, ServingNutrition>> {
  const imported = await db.select().from(foods).where(like(foods.id, 'bitrecipe-%'));
  const byId = new Map(imported.map((f) => [f.id, f]));
  const out = new Map<string, ServingNutrition>();
  for (const r of recipes) {
    const f = byId.get(bitfitFoodId(r.id));
    if (f) {
      try {
        const n = JSON.parse(f.nutrients ?? '{}') as { calories?: number | null; protein?: number | null };
        if (typeof n.calories === 'number') {
          out.set(r.id, { calories: n.calories, protein: typeof n.protein === 'number' ? n.protein : null });
          continue;
        }
      } catch {
        /* fall through to bitrecipe's estimate */
      }
    }
    if (r.nutrition && !r.nutritionStale) out.set(r.id, { calories: r.nutrition.calories, protein: r.nutrition.protein });
  }
  return out;
}

export async function importedBitrecipeFood(recipeId: string): Promise<Food | null> {
  const rows = await db.select().from(foods).where(eq(foods.id, bitfitFoodId(recipeId))).limit(1);
  return rows[0] ?? null;
}
