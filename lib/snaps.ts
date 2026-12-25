/**
 * "Snap now, sort later": a photo of a meal, waiting to be turned into food.
 *
 * A snap is not food. It counts for nothing — no calories, no totals, no
 * Health Connect — until you sort it, because a photo is not a measurement.
 * Fuel shows waiting snaps in their own box so they are never mistaken for
 * logged meals.
 *
 * Stored as a JSON list in the settings table (key `to_sort`), so it is in the
 * export and backup like every other setting. The photo itself is a file on
 * this phone; a snap restored on another phone may point at nothing, and the
 * sort screen says so.
 */
import { MEAL_TYPES, type MealType } from '@/db/schema';

export type Snap = {
  id: string;
  photoUri: string;
  meal: MealType;
  takenAt: number;
};

export const SNAP_DIR = 'to-sort';

export function parseSnaps(raw: string | null | undefined): Snap[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (s): s is Snap =>
        s != null &&
        typeof s.id === 'string' &&
        typeof s.photoUri === 'string' &&
        typeof s.takenAt === 'number' &&
        Number.isFinite(s.takenAt) &&
        (MEAL_TYPES as readonly string[]).includes(s.meal)
    );
  } catch {
    return [];
  }
}

export const serializeSnaps = (snaps: Snap[]) => JSON.stringify(snaps);

/** "Lunch · 12:40 today" — what the waiting photo was. */
export function describeSnap(s: Snap, now: Date = new Date()): string {
  const at = new Date(s.takenAt);
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const when = sameDay(at, now)
    ? `${time} today`
    : sameDay(at, y)
      ? `${time} yesterday`
      : at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${s.meal[0].toUpperCase()}${s.meal.slice(1)} · ${when}`;
}
