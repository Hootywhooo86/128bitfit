/**
 * bitrecipe's meal plan, read in bitfit: what's planned tonight and this
 * week, how the planned meals sit against your targets, and adding the
 * week's recipes to bitrecipe's grocery list.
 *
 * Shapes match bitrecipe (app/js/app.js, app/js/sync.js):
 * - plan: profile row `me`, `data.plan.days = { 'YYYY-MM-DD': [recipeId, …] }`
 * - grocery: row `grocery/list`, `data = { entries: [{ rid, servings, skip }], manual, checked, … }`.
 *   An entry is a recipe to shop for; bitrecipe works out the lines, merges
 *   them by aisle and leaves out what's in your pantry.
 *
 * Pure.
 */
import type { BitRecipe } from './bitrecipe';

export type PlanDays = Record<string, string[]>;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The plan out of bitrecipe's profile data. Anything malformed is dropped, never guessed. */
export function parsePlan(profile: unknown): PlanDays {
  const days = (profile as { plan?: { days?: unknown } } | null)?.plan?.days;
  if (!days || typeof days !== 'object') return {};
  const out: PlanDays = {};
  for (const [k, v] of Object.entries(days as Record<string, unknown>)) {
    if (!DAY_RE.test(k) || !Array.isArray(v)) continue;
    const ids = v.filter((x): x is string => typeof x === 'string' && x !== '');
    if (ids.length) out[k] = ids;
  }
  return out;
}

export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Monday to Sunday of the week `today` is in, as day keys. bitrecipe's week starts Monday too. */
export function weekKeys(today: Date): string[] {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return localDayKey(x);
  });
}

/** Per-serving nutrition bitfit can trust for a recipe: the imported food's, else bitrecipe's current estimate. */
export type ServingNutrition = { calories: number; protein: number | null };

export type PlanVsTargets =
  | { status: 'empty' }
  | {
      status: 'no-nutrition';
      /** Planned recipes with no nutrition to count. */
      missing: string[];
    }
  | {
      status: 'ok';
      /** Days with at least one recipe that has nutrition. */
      days: number;
      avgKcal: number;
      /**
       * Null unless every counted recipe knows its protein: an average with
       * some recipes' protein left out would understate it.
       */
      avgProtein: number | null;
      /** Counted recipes whose protein is unknown. */
      proteinUnknown: string[];
      kcalTarget: number;
      proteinTarget: number;
      /** Planned recipes left out because they have no nutrition. */
      missing: string[];
    };

/**
 * The week's planned meals against your daily targets: one serving of each
 * planned recipe, averaged over the days that have something counted.
 * Recipes without nutrition are named and left out, never estimated here.
 */
export function planVsTargets(input: {
  plan: PlanDays;
  week: readonly string[];
  recipes: ReadonlyMap<string, Pick<BitRecipe, 'title'>>;
  nutrition: ReadonlyMap<string, ServingNutrition>;
  kcalTarget: number;
  proteinTarget: number;
}): PlanVsTargets {
  const missing = new Set<string>();
  let days = 0;
  let kcal = 0;
  let protein = 0;
  const proteinUnknown = new Set<string>();
  let any = false;
  for (const day of input.week) {
    const ids = input.plan[day] ?? [];
    let counted = false;
    for (const id of ids) {
      const r = input.recipes.get(id);
      if (!r) continue;
      any = true;
      const n = input.nutrition.get(id);
      if (!n) {
        missing.add(r.title);
        continue;
      }
      counted = true;
      kcal += n.calories;
      if (n.protein != null) protein += n.protein;
      else proteinUnknown.add(r.title);
    }
    if (counted) days++;
  }
  if (!any) return { status: 'empty' };
  if (days === 0) return { status: 'no-nutrition', missing: [...missing] };
  return {
    status: 'ok',
    days,
    avgKcal: Math.round(kcal / days),
    avgProtein: proteinUnknown.size === 0 ? Math.round(protein / days) : null,
    proteinUnknown: [...proteinUnknown],
    kcalTarget: input.kcalTarget,
    proteinTarget: input.proteinTarget,
    missing: [...missing],
  };
}

/** One sentence for the Fuel screen. */
export function planVsTargetsLine(p: PlanVsTargets): string {
  if (p.status === 'empty') return 'Nothing planned this week.';
  if (p.status === 'no-nutrition') {
    return `No nutrition yet for ${p.missing.join(', ')}. Bring a recipe in to count it.`;
  }
  const dayWord = p.days === 1 ? 'day' : 'days';
  const prot =
    p.avgProtein == null
      ? `protein unknown (no protein for ${p.proteinUnknown.join(', ')})`
      : `${p.avgProtein} g protein of ${p.proteinTarget} g`;
  const left = p.missing.length ? ` Not counted (no nutrition): ${p.missing.join(', ')}.` : '';
  return `Planned meals average ${p.avgKcal} kcal of your ${p.kcalTarget} kcal target and ${prot}, over ${p.days} ${dayWord}. Other meals and snacks aren't in the plan.${left}`;
}

export type GroceryList = {
  entries: { rid: string; servings: number; skip: string[] }[];
  manual: { id: string; text: string }[];
  checked: Record<string, boolean>;
  [k: string]: unknown;
};

/** bitrecipe's list as stored, or an empty one. Unknown fields (shareBook, snap) are kept. */
export function parseGrocery(data: unknown): GroceryList {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return {
    ...d,
    entries: Array.isArray(d.entries) ? (d.entries as GroceryList['entries']) : [],
    manual: Array.isArray(d.manual) ? (d.manual as GroceryList['manual']) : [],
    checked: d.checked && typeof d.checked === 'object' ? (d.checked as Record<string, boolean>) : {},
  };
}

/**
 * Adds each recipe that isn't already on the list, the way bitrecipe's own
 * "add to list" does: full servings, nothing skipped (bitrecipe skips pantry
 * items itself). Recipes already there are left exactly as they are.
 */
export function addRecipesToGrocery(
  list: GroceryList,
  recipes: readonly Pick<BitRecipe, 'id' | 'servings'>[]
): { list: GroceryList; added: number } {
  const have = new Set(list.entries.map((e) => e.rid));
  const add = recipes.filter((r, i) => !have.has(r.id) && recipes.findIndex((x) => x.id === r.id) === i);
  return {
    list: { ...list, entries: [...list.entries, ...add.map((r) => ({ rid: r.id, servings: r.servings, skip: [] }))] },
    added: add.length,
  };
}
