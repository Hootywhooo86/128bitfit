import { describe, expect, it } from 'vitest';
import { cleanMealName, itemFromLog, mealTotals, parseSavedMeals, scaleItem } from './saved-meals';

const log = (over: Partial<Parameters<typeof itemFromLog>[0]> = {}) => ({
  id: 'fl1',
  foodId: 'egg',
  displayName: 'Egg, whole, raw',
  servings: 2,
  servingSize: 50,
  servingUnit: 'g',
  calories: 143,
  protein: 12.6,
  fat: 9.5,
  carb: 0.7,
  ...over,
});

describe('saved meals', () => {
  it('snapshots a log, keeping unknown macros unknown', () => {
    const item = itemFromLog(log({ id: 'x', foodId: null, displayName: 'AI toast', protein: null }));
    expect(item).toMatchObject({ key: 'x', foodId: null, name: 'AI toast', protein: null, calories: 143 });
  });

  it('scales an item and its macros together', () => {
    expect(scaleItem(itemFromLog(log()), 1.5)).toMatchObject({ servings: 3, calories: 214.5, protein: 18.9 });
  });

  it('totals the chosen items and flags a floor when a macro is unknown', () => {
    const t = mealTotals([itemFromLog(log()), itemFromLog(log({ id: 'b', protein: null, calories: 100 }))]);
    expect(t.calories).toBe(243);
    expect(t.protein).toBeCloseTo(12.6);
    expect(t.partial).toBe(true);
  });

  it('round-trips through the stored JSON and skips broken entries', () => {
    const good = { id: 'sm1', name: 'Breakfast', createdAt: 1, items: [itemFromLog(log())] };
    const raw = JSON.stringify([good, { id: 'bad' }, { id: 'sm2', name: 'Empty', items: [{ name: 'x', servings: 0 }] }]);
    expect(parseSavedMeals(raw)).toEqual([good]);
    expect(parseSavedMeals('nope')).toEqual([]);
  });

  it('skips an item whose calories cannot be read rather than logging it as 0 kcal', () => {
    const raw = JSON.stringify([
      { id: 'sm1', name: 'Lunch', createdAt: 1, items: [{ ...itemFromLog(log()), calories: 'x' }, itemFromLog(log({ id: 'b' }))] },
    ]);
    const [meal] = parseSavedMeals(raw);
    expect(meal.items).toHaveLength(1);
    expect(meal.items[0].calories).toBe(143);
  });

  it('tidies names', () => {
    expect(cleanMealName('  my   usual\\nbreakfast ')).toBe('my usual\\nbreakfast');
    expect(cleanMealName('x'.repeat(60))).toHaveLength(40);
  });
});
