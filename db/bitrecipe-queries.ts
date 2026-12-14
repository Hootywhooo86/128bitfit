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
