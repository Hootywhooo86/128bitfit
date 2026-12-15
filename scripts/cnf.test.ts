import { describe, expect, it, vi } from 'vitest';

vi.mock('dotenv', () => ({ config: () => ({}) }));

// @ts-expect-error — plain .mjs build script, no types
const { cnfFoods, parseCsv } = await import('./build-food-db.mjs');

const names = [
  { Food_Code: '61', Food_Description_EN: 'Milk, fluid, partly skimmed, 2% M.F.', Alternate_Description_EN: '', Food_Source_Code: '37' },
  { Food_Code: '99', Food_Description_EN: 'Butter, salted', Alternate_Description_EN: '', Food_Source_Code: '0' },
  { Food_Code: '7', Food_Description_EN: 'Beef pot roast', Alternate_Description_EN: 'Beef stew', Food_Source_Code: '35' },
  { Food_Code: '8', Food_Description_EN: 'No energy food', Alternate_Description_EN: '', Food_Source_Code: '23' },
];
const amounts = [
  { Food_Code: '61', Nutrient_Code: '208', Nutrient_Amount: '47' },
  { Food_Code: '61', Nutrient_Code: '203', Nutrient_Amount: '3.3' },
  { Food_Code: '61', Nutrient_Code: '328', Nutrient_Amount: '1.939337522' },
  { Food_Code: '61', Nutrient_Code: '999', Nutrient_Amount: '5' },
  { Food_Code: '99', Nutrient_Code: '208', Nutrient_Amount: '717' },
  { Food_Code: '7', Nutrient_Code: '208', Nutrient_Amount: '90' },
  { Food_Code: '8', Nutrient_Code: '203', Nutrient_Amount: '1' },
];
const measures = [
  { Measure_Code: '1', Measure_Description_and_Unit_EN: '250 ml' },
  { Measure_Code: '2', Measure_Description_and_Unit_EN: 'total refuse' },
];
const conversions = [
  { Food_Code: '61', Measure_Type_Code: '6', Measure_Code: '1', Measure_Weight_Conversion: '257.819' },
  { Food_Code: '61', Measure_Type_Code: '3', Measure_Code: '2', Measure_Weight_Conversion: '0' },
];

describe('Canadian Nutrient File mapping', () => {
  const { foods, skippedUsdaCopy, skippedNoEnergy } = cnfFoods({ names, amounts, measures, conversions });

  it('skips unchanged USDA copies and foods with no energy', () => {
    expect(foods.map((f: { id: string }) => f.id)).toEqual(['cnf-61', 'cnf-7']);
    expect(skippedUsdaCopy).toBe(1);
    expect(skippedNoEnergy).toBe(1);
  });

  it('maps per-100 g nutrients and leaves unmeasured ones null, not zero', () => {
    const milk = foods[0];
    expect(milk.source).toBe('cnf');
    expect(milk.nutrition_basis).toBe('per_100g');
    expect(milk.nutrients.calories).toBe(47);
    expect(milk.nutrients.protein).toBe(3.3);
    expect(milk.nutrients.vitamin_d).toBe(1.9393);
    expect(milk.nutrients.fat).toBeNull();
  });

  it('uses user-defined measures as gram portions, never refuse rows', () => {
    expect(foods[0].portions).toEqual([{ label: '250 ml', grams: 257.8 }]);
    expect(foods[0].serving_size).toBe(257.8);
    expect(foods[1].portions).toBeUndefined();
    expect(foods[1].serving_size).toBe(100);
    expect(foods[1].description).toBe('Beef pot roast (Beef stew)');
  });

  it('parses quoted CSV with a BOM', () => {
    const rows = parseCsv('﻿A,B\r\n1,"x, ""y"""\r\n');
    expect(rows).toEqual([{ A: '1', B: 'x, "y"' }]);
  });
});
