/**
 * "Your usual": what you actually eat at a meal, found from your own log.
 *
 * Pure. The rule is deliberately strict, because a one-tap button that logs
 * the wrong food is worse than no button:
 *
 * - The slot has to have been logged on at least MIN_DAYS different days in
 *   the window. Fewer than that and there is no pattern, only a meal.
 * - A food is part of the usual if it was in that slot on at least MIN_DAYS
 *   days AND on at least half the days the slot was logged at all.
 * - The amount is the most recent one, which is the one copied.
 *
 * Nothing is invented: a brand-new log has no usual, and the screen shows
 * nothing rather than a guess.
 */
import type { MealType } from '@/db/schema';

export const MIN_DAYS = 3;
export const WINDOW_DAYS = 28;

export type UsualLogRow = {
  id: string;
  mealType: string;
  /** The calendar day the log belongs to, as dayKey() spells it. */
  day: string;
  loggedAt: number;
  foodId: string | null;
  name: string;
  calories: number | null;
};

export type UsualItem = {
  key: string;
  /** The most recent log of it — the one that gets copied. */
  logId: string;
  name: string;
  calories: number | null;
  days: number;
};

export type UsualMeal = {
  meal: MealType;
  items: UsualItem[];
  /** Known calories only; null when every item's calories are unknown. */
  calories: number | null;
  /** How many days the slot was logged in the window. */
  slotDays: number;
};

/**
 * The AI names a food with its portion, "Eggs (2 large)", and words the
 * portion differently each time. Without the bracket it is one food.
 */
export const itemKey = (r: { foodId: string | null; name: string }) =>
  r.foodId ? `id:${r.foodId}` : `custom:${r.name.trim().toLowerCase().replace(/(\S)\s*\([^()]*\)$/, '$1')}`;

export function usualFor(meal: MealType, rows: UsualLogRow[]): UsualMeal | null {
  const inSlot = rows.filter((r) => r.mealType === meal);
  const slotDays = new Set(inSlot.map((r) => r.day));
  if (slotDays.size < MIN_DAYS) return null;

  const byKey = new Map<string, { days: Set<string>; latest: UsualLogRow }>();
  for (const r of inSlot) {
    const k = itemKey(r);
    const e = byKey.get(k);
    if (!e) byKey.set(k, { days: new Set([r.day]), latest: r });
    else {
      e.days.add(r.day);
      if (r.loggedAt > e.latest.loggedAt) e.latest = r;
    }
  }

  const items: UsualItem[] = [];
  for (const [key, e] of byKey) {
    if (e.days.size < MIN_DAYS) continue;
    if (e.days.size * 2 < slotDays.size) continue;
    items.push({
      key,
      logId: e.latest.id,
      name: e.latest.name,
      calories: e.latest.calories,
      days: e.days.size,
    });
  }
  if (items.length === 0) return null;
  items.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));

  const known = items.filter((i) => i.calories != null);
  return {
    meal,
    items,
    calories: known.length ? known.reduce((n, i) => n + (i.calories ?? 0), 0) : null,
    slotDays: slotDays.size,
  };
}

/**
 * What is left of the usual to log, given what the slot already holds.
 *
 * Coffee logged first leaves the oats. But a slot holding anything that is not
 * part of the usual means you ate something else, so nothing is offered:
 * adding the usual on top would log a second lunch.
 */
export function remainingUsual(u: UsualMeal, loggedKeys: string[]): UsualMeal | null {
  const usualKeys = new Set(u.items.map((i) => i.key));
  if (loggedKeys.some((k) => !usualKeys.has(k))) return null;
  const have = new Set(loggedKeys);
  const items = u.items.filter((i) => !have.has(i.key));
  if (items.length === 0) return null;
  const known = items.filter((i) => i.calories != null);
  return {
    ...u,
    items,
    calories: known.length ? known.reduce((n, i) => n + (i.calories ?? 0), 0) : null,
  };
}

/** "Oats + coffee", or "Oats, coffee + 2 more" when it would not fit a line. */
export function usualLabel(u: UsualMeal, max = 2): string {
  const names = u.items.map((i) => i.name);
  if (names.length <= max) return names.join(' + ');
  return `${names.slice(0, max).join(', ')} + ${names.length - max} more`;
}

/**
 * Which slot "now" means. Snack is never the default for a one-tap usual: an
 * afternoon tap with no lunch logged most likely means lunch.
 */
export function slotForHour(hour: number): Exclude<MealType, 'snack'> {
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  return 'dinner';
}

/** Copy yesterday: which of yesterday's logs in a slot to copy, if today's slot is empty. */
export function sameAsYesterday<T extends { mealType: string }>(
  meal: MealType,
  yesterday: T[],
  today: T[]
): T[] {
  if (today.some((l) => l.mealType === meal)) return [];
  return yesterday.filter((l) => l.mealType === meal);
}
