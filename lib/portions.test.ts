import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Food } from '@/db/schema';
import { nutrientsForServings } from './nutrition';
import { asLogged, countDefaults, GRAMS_KEY, logServing, parsePortions, portionChoices } from './portions';

const egg = {
  servingSize: 50,
  servingUnit: 'g',
  nutritionBasis: 'per_100g',
  nutrients: JSON.stringify({ calories: 143, protein: 12.6, fat: 9.5, carb: 0.7 }),
  portions: JSON.stringify([
    { label: '1 egg', grams: 50 },
    { label: '1 cup', grams: 245 },
  ]),
} as unknown as Food;

describe('portions', () => {
  it('offers the food serving by its everyday name, then other portions, then grams', () => {
    const c = portionChoices(egg);
    expect(c.map((x) => x.label)).toEqual(['1 egg (50 g)', '1 cup (245 g)', 'grams']);
  });

  it('logs two eggs as two eggs, with the right nutrition', () => {
    const own = portionChoices(egg)[0];
    const s = logServing(egg, own, 2);
    expect(s).toEqual({ servings: 2, servingSize: 50, servingUnit: 'g' });
    expect(nutrientsForServings(asLogged(egg, s.servingSize), s.servings).calories).toBeCloseTo(143);
  });

  it('logs a cup and grams by their weight', () => {
    const cup = portionChoices(egg)[1];
    const s = logServing(egg, cup, 1);
    expect(s).toEqual({ servings: 1, servingSize: 245, servingUnit: 'g · 1 cup' });
    expect(nutrientsForServings(asLogged(egg, s.servingSize), 1).calories).toBeCloseTo(350.35);
    const g = portionChoices(egg).find((x) => x.key === GRAMS_KEY)!;
    const sg = logServing(egg, g, 30);
    expect(nutrientsForServings(asLogged(egg, sg.servingSize), sg.servings).calories).toBeCloseTo(42.9);
    expect(countDefaults(g)).toEqual({ start: 100, step: 10 });
  });

  it('keeps a per-serving label food to its own serving', () => {
    const bar = { ...egg, nutritionBasis: 'per_serving', servingUnit: 'bar', servingSize: 1 } as Food;
    expect(portionChoices(bar).map((c) => c.key)).toEqual(['own']);
  });

  it('ignores broken portion data', () => {
    expect(parsePortions('not json')).toEqual([]);
    expect(parsePortions(JSON.stringify([{ label: '', grams: 5 }, { label: 'x', grams: 0 }, { label: '1 tbsp', grams: 16 }]))).toEqual([
      { label: '1 tbsp', grams: 16 },
    ]);
  });

  it('is carried by the bundled catalogue: an egg is 50 g', () => {
    const foods = JSON.parse(readFileSync(resolve(process.cwd(), 'assets/data/foods.json'), 'utf8')) as {
      name: string;
      portions?: { label: string; grams: number }[];
    }[];
    const raw = foods.find((f) => f.name === 'Egg, whole, raw')!;
    expect(raw.portions?.[0]).toEqual({ label: '1 egg', grams: 50 });
    const labels = foods.flatMap((f) => f.portions ?? []).map((p) => p.label);
    expect(labels.some((l) => /guideline amount|school|quantity not specified/i.test(l))).toBe(false);
  });
});
