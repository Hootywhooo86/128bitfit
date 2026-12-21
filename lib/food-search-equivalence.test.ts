import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as v1 from './__fixtures__/food-search-v1';
import { buildIndex, searchIndex } from './food-search';

/**
 * The typo pass now finds near words in the catalogue's vocabulary once per
 * query, and padded variants are built once per query rather than per food.
 * Neither may change a single result: every query below must return the same
 * ids in the same order as the original implementation, on the real bundled
 * catalogue — exact words, prefixes, synonyms, typos and nonsense alike.
 */
type Raw = { id: number | string; name: string; brand: string | null; source: string };
const raw = JSON.parse(readFileSync(resolve(process.cwd(), 'assets/data/foods.json'), 'utf8')) as Raw[];
const foods = raw.map((f) => ({ id: String(f.id), name: f.name, brand: f.brand, source: f.source }));
const index = buildIndex(foods);
const oldIndex = v1.buildIndex(foods);

const QUERIES = [
  'e', 'eg', 'egg', 'egg l', 'egg large', 'large egg', 'eggs',
  'chicken', 'chicken breast', 'chiken breast', 'chiken brest', 'chicken brest',
  'banana', 'bananna', 'bananas', 'brocolli', 'broccoli raw', 'spinach',
  'greek yoghurt', 'yogurt plain', 'prawns', 'courgette', 'aubergine',
  'oj', 'pb', 'peanut butter', 'oats', 'porridge', 'oatmeal cooked',
  'rice', 'white rice cooked', 'brown rcie', 'salmon', 'salmn atlantic',
  'beef ground 90%', 'mince beef', 'pork chop', 'turkey', 'tofu', 'tempeh',
  'milk 2%', 'whole milk', 'cheddar', 'chedar cheese', 'mozzarela',
  'apple', 'aple', 'avocado', 'avacado', 'sweet potato', 'potatoe',
  'bread whole wheat', 'bagel', 'pasta', 'spagetti', 'pizza cheese',
  'baby food', 'infant formula', 'protein powder', 'whey',
  'coke', 'soda', 'beer', 'wine red', 'coffee', 'cofee', 'tea',
  'xqzv', 'qqqqqqq', 'the', 'a of', '1%', '2.5', 'café', 'jalapeño',
];

describe('faster food search', () => {
  it('returns exactly what the original returned, query for query', () => {
    for (const q of QUERIES) {
      expect(searchIndex(index, q, { limit: 40 }), q).toEqual(v1.searchIndex(oldIndex, q, { limit: 40 }));
    }
  });

  it('matches with logged-food boosts and a long limit too', () => {
    const logged = new Map(foods.slice(0, 400).map((f, i) => [f.id, 1 + (i % 12)]));
    for (const q of ['egg', 'chiken', 'rice', 'bananna', 'milk']) {
      expect(searchIndex(index, q, { limit: 200, logged }), q).toEqual(v1.searchIndex(oldIndex, q, { limit: 200, logged }));
    }
  });

  it('is faster on typos, which used to measure every word of every food', () => {
    const time = (fn: () => void, n = 5) => {
      fn();
      const t = performance.now();
      for (let i = 0; i < n; i++) fn();
      return (performance.now() - t) / n;
    };
    const typos = ['bananna', 'chiken brest', 'avacado', 'xqzv'];
    const before = time(() => typos.forEach((q) => v1.searchIndex(oldIndex, q)));
    const after = time(() => typos.forEach((q) => searchIndex(index, q)));
    const plainBefore = time(() => ['egg', 'chicken breast', 'rice'].forEach((q) => v1.searchIndex(oldIndex, q)));
    const plainAfter = time(() => ['egg', 'chicken breast', 'rice'].forEach((q) => searchIndex(index, q)));
    console.log(
      `[bench] 4 typo searches over ${foods.length} foods: ${before.toFixed(1)} ms → ${after.toFixed(1)} ms; ` +
        `3 exact: ${plainBefore.toFixed(1)} ms → ${plainAfter.toFixed(1)} ms`
    );
    expect(after).toBeLessThan(before);
  });
});
