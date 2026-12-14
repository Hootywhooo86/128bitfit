import { describe, expect, it } from 'vitest';
import { bitfitFoodId, ingredientText, parseNutrition, recipeFromRow, recipeSig } from './bitrecipe';

const ingredients = [
  { id: 'flour', qty: 2.25, unit: 'cup', item: 'all-purpose flour' },
  { id: 'eggs', qty: 2, unit: '', item: 'egg', prep: 'room temperature' },
  { id: 'salt', qty: null, unit: '', item: 'salt', loose: 'a pinch of' },
];

const row = (extra: Record<string, unknown> = {}) => ({
  id: 'r1',
  modified: 1700,
  data: { id: 'r1', title: 'Cookies', servings: 24, servingsLabel: 'cookies', ingredients, source: { url: 'https://x.test' }, ...extra },
});

describe('bitrecipe', () => {
  it('reads a synced recipe', () => {
    const r = recipeFromRow(row())!;
    expect(r).toMatchObject({ id: 'r1', title: 'Cookies', servings: 24, servingsLabel: 'cookies', nutrition: null, sourceUrl: 'https://x.test' });
    expect(r.ingredients.map(ingredientText)).toEqual(['2.25 cup all-purpose flour', '2 egg, room temperature', 'a pinch of salt']);
  });

  it("uses bitrecipe's estimate while the recipe is unchanged, and flags it once it is not", () => {
    const sig = recipeSig(24, ingredients);
    const fresh = recipeFromRow(row({ nutrition: { calories: 180, protein: 2, carbs: 24, fat: 9, fiber: 1, sugar: 14, sodium: 120, note: 'n', sig } }))!;
    expect(fresh.nutrition).toMatchObject({ calories: 180, carbs: 24 });
    expect(fresh.nutritionStale).toBe(false);
    const stale = recipeFromRow(row({ servings: 12, nutrition: { calories: 180, sig } }))!;
    expect(stale.nutritionStale).toBe(true);
  });

  it('skips rows that are not usable recipes', () => {
    expect(recipeFromRow({ id: 'x', data: null })).toBeNull();
    expect(recipeFromRow({ id: 'x', data: { title: 'No ingredients', ingredients: [] } })).toBeNull();
  });

  it('reads an estimate reply and refuses nonsense', () => {
    expect(parseNutrition('Here: {"calories": 412.34, "protein": "30", "carbs": 40, "fat": 12, "note": "1 of 4"}')).toMatchObject({
      calories: 412.3,
      protein: 30,
      sodium: null,
      note: '1 of 4',
    });
    expect(parseNutrition('{"calories": 0}')).toBeNull();
    expect(parseNutrition('no json')).toBeNull();
  });

  it('keeps one bitfit food per recipe', () => {
    expect(bitfitFoodId('r1')).toBe('bitrecipe-r1');
  });
});
