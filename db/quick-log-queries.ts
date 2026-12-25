/**
 * The fast ways in: your usual, same as yesterday, and "snap now, sort later".
 *
 * Every one of them ends in the same insert as every other food path
 * (logFoodAgain → insertFoodLog), so widgets, Health Connect and the export
 * see nothing different.
 */
import { desc, eq, gte } from 'drizzle-orm';
import { db } from './client';
import { MEAL_TYPES, foodLogs, foods, type MealType } from './schema';
import { getSetting, setSetting } from './settings-store';
import { listFoodLogsForDay, logFoodAgain, type FoodLogWithName } from './food-queries';
import { newId } from './id';
import { dayKey, startOfDay } from '@/lib/fuel-day';
import { parseFast } from '@/lib/fasting';
import { mealTimestamp } from '@/lib/meal-time';
import {
  WINDOW_DAYS,
  itemKey,
  remainingUsual,
  sameAsYesterday,
  usualFor,
  usualLabel,
  type UsualLogRow,
  type UsualMeal,
} from '@/lib/usual-meals';
import { parseSnaps, serializeSnaps, type Snap } from '@/lib/snaps';

const MAIN_MEALS = ['breakfast', 'lunch', 'dinner'] as const;

async function usualRows(now: Date): Promise<UsualLogRow[]> {
  const since = startOfDay(now);
  since.setDate(since.getDate() - WINDOW_DAYS);
  const rows = await db
    .select({
      id: foodLogs.id,
      mealType: foodLogs.mealType,
      loggedAt: foodLogs.loggedAt,
      foodId: foodLogs.foodId,
      customName: foodLogs.customName,
      calories: foodLogs.calories,
      foodName: foods.name,
    })
    .from(foodLogs)
    .leftJoin(foods, eq(foodLogs.foodId, foods.id))
    .where(gte(foodLogs.loggedAt, since))
    .orderBy(desc(foodLogs.loggedAt));
  return rows.map((r) => {
    const at = new Date(r.loggedAt);
    return {
      id: r.id,
      mealType: r.mealType,
      day: dayKey(at),
      loggedAt: at.getTime(),
      foodId: r.foodId,
      name: r.customName || r.foodName || 'Food',
      calories: r.calories,
    };
  });
}

/** The usual for each main meal that has one. Empty on a new install. */
export async function getUsuals(now: Date = new Date()): Promise<Partial<Record<MealType, UsualMeal>>> {
  const rows = await usualRows(now);
  const out: Partial<Record<MealType, UsualMeal>> = {};
  for (const m of MAIN_MEALS) {
    const u = usualFor(m, rows);
    if (u) out[m] = u;
  }
  return out;
}

export async function getUsual(meal: MealType, now: Date = new Date()): Promise<UsualMeal | null> {
  return usualFor(meal, await usualRows(now));
}

export type QuickLogResult = { logged: number; message: string };

const loggedKeys = (logs: FoodLogWithName[], meal: MealType) =>
  logs.filter((l) => l.mealType === meal).map((l) => itemKey({ foodId: l.foodId, name: l.displayName }));

/** What of the usual is still to log on `day`, or null. What the Fuel card and widget offer. */
export async function openUsual(
  meal: MealType,
  day: Date = new Date(),
  now: Date = new Date()
): Promise<UsualMeal | null> {
  const [usual, logs] = await Promise.all([getUsual(meal, now), listFoodLogsForDay(day)]);
  return usual ? remainingUsual(usual, loggedKeys(logs, meal)) : null;
}

// One at a time: two quick taps would both read the slot as empty, and log
// breakfast twice.
let queue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

/**
 * Logs the usual for a meal on `day`. Declines, in one sentence, when the slot
 * already holds it or something else.
 */
export function logUsual(meal: MealType, day: Date = new Date(), now: Date = new Date()): Promise<QuickLogResult> {
  return oneAtATime(async () => {
    const usual = await getUsual(meal, now);
    if (!usual) {
      return { logged: 0, message: `No usual ${meal} yet. Log the same thing on three days and it shows up.` };
    }
    const todo = remainingUsual(usual, loggedKeys(await listFoodLogsForDay(day), meal));
    if (!todo) {
      return { logged: 0, message: `You have already logged ${meal}, so nothing was added.` };
    }
    const at = mealTimestamp(meal, day, now);
    for (const item of todo.items) {
      await logFoodAgain(item.logId, { portions: 1, mealType: meal, loggedAt: at });
    }
    return { logged: todo.items.length, message: `Logged ${usualLabel(todo, 3)} for ${meal}.` };
  });
}

/**
 * The same, from outside the app (a notification or the widget), where nobody
 * can be asked "break your fast?". A running fast wins.
 */
export async function logUsualFromOutside(meal: MealType, day: Date = new Date()): Promise<QuickLogResult> {
  if (parseFast(await getSetting('fast'))) {
    return { logged: 0, message: 'You are fasting, so nothing was logged. End the fast in Fuel first.' };
  }
  return logUsual(meal, day);
}

/** Same calendar time of day, `day` instead of the day before. Never in the future. */
function movedTo(from: Date, day: Date, now: Date): Date {
  const at = new Date(day);
  at.setHours(from.getHours(), from.getMinutes(), from.getSeconds(), 0);
  return at.getTime() > now.getTime() ? new Date(now) : at;
}

/**
 * Copies the day before's `meal` into `day`. With no meal, copies every slot
 * that is empty on `day`. Never adds to a slot you have already logged.
 */
export function copyYesterday(day: Date, meal: MealType | null, now: Date = new Date()): Promise<QuickLogResult> {
  return oneAtATime(async () => {
    const [yesterday, today] = await Promise.all([dayBeforeLogs(day), listFoodLogsForDay(day)]);
    let logged = 0;
    for (const m of meal ? [meal] : MEAL_TYPES) {
      for (const log of sameAsYesterday(m, yesterday, today)) {
        await logFoodAgain(log.id, { portions: 1, mealType: m, loggedAt: movedTo(new Date(log.loggedAt), day, now) });
        logged += 1;
      }
    }
    return {
      logged,
      message: logged
        ? `Copied ${logged} item${logged === 1 ? '' : 's'} from the day before.`
        : 'Nothing to copy. Those meals are already logged, or the day before was empty.',
    };
  });
}

/** The day before's logs, for the "same as yesterday" buttons. */
export function dayBeforeLogs(day: Date): Promise<FoodLogWithName[]> {
  const before = startOfDay(day);
  before.setDate(before.getDate() - 1);
  return listFoodLogsForDay(before);
}

// ---- Snap now, sort later -------------------------------------------------

const SNAPS_KEY = 'to_sort';

export async function listSnaps(): Promise<Snap[]> {
  return parseSnaps(await getSetting(SNAPS_KEY));
}

export function addSnap(snap: Omit<Snap, 'id'>): Promise<Snap> {
  return oneAtATime(async () => {
    const added: Snap = { ...snap, id: newId('snap') };
    await setSetting(SNAPS_KEY, serializeSnaps([...(await listSnaps()), added]));
    return added;
  });
}

export async function getSnap(id: string): Promise<Snap | null> {
  return (await listSnaps()).find((s) => s.id === id) ?? null;
}

export function removeSnap(id: string): Promise<void> {
  return oneAtATime(async () => {
    await setSetting(SNAPS_KEY, serializeSnaps((await listSnaps()).filter((s) => s.id !== id)));
  });
}

/** Was anything logged in this slot today? The meal nudges skip slots that were. */
export async function loggedSlotsOn(day: Date): Promise<Set<string>> {
  const logs = await listFoodLogsForDay(day);
  return new Set(logs.map((l) => l.mealType));
}
