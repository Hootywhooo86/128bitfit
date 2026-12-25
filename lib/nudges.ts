/**
 * Reminders you set yourself: meal nudges and the evening water reminder.
 *
 * Pure — the times and the wording. The OS side is lib/nudge-notifications.ts.
 *
 * Both are off until you turn them on. Neither keeps score: no streaks, no
 * "you missed one", nothing in the game layer. Swiping one away costs nothing.
 */
import type { MealType } from '@/db/schema';

export type MainMeal = Exclude<MealType, 'snack'>;
export const MAIN_MEALS: MainMeal[] = ['breakfast', 'lunch', 'dinner'];

export type MealNudgePrefs = {
  enabled: boolean;
  /** "HH:MM", or null for a meal you do not want nudged. */
  times: Record<MainMeal, string | null>;
};

export const DEFAULT_MEAL_NUDGES: MealNudgePrefs = {
  enabled: false,
  times: { breakfast: '08:30', lunch: '12:30', dinner: '18:30' },
};

export type WaterReminderPrefs = {
  enabled: boolean;
  start: string;
  end: string;
  everyMinutes: number;
  /** Your words. */
  message: string;
};

export const DEFAULT_WATER_REMINDER: WaterReminderPrefs = {
  enabled: false,
  start: '19:30',
  end: '22:30',
  everyMinutes: 60,
  message: 'Drink some water. No snacks.',
};

export const INTERVAL_CHOICES = [30, 45, 60, 90, 120] as const;
export const MIN_INTERVAL = 30;
/** Android keeps a limited number of alarms per app; this stays well under it. */
export const MAX_REMINDERS_A_DAY = 24;
export const MAX_MESSAGE = 80;
/** Meal nudges are scheduled this many days ahead and topped up whenever the app opens. */
export const NUDGE_DAYS_AHEAD = 7;

export function parseClock(v: unknown): { hour: number; minute: number } | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export const formatClock = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

/** Moves a clock time, wrapping at midnight. */
export function shiftClock(v: string, minutes: number): string {
  const c = parseClock(v);
  if (!c) return v;
  const t = (((c.hour * 60 + c.minute + minutes) % 1440) + 1440) % 1440;
  return formatClock(Math.floor(t / 60), t % 60);
}

/** "6:30 pm" style, for the screen. */
export function describeClock(v: string): string {
  const c = parseClock(v);
  if (!c) return v;
  return new Date(2000, 0, 1, c.hour, c.minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function parseMealNudges(raw: string | null | undefined): MealNudgePrefs {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== 'object') return DEFAULT_MEAL_NUDGES;
    const times = { ...DEFAULT_MEAL_NUDGES.times };
    for (const m of MAIN_MEALS) {
      const t = v.times?.[m];
      if (t === null) times[m] = null;
      else if (parseClock(t)) times[m] = t;
    }
    return { enabled: v.enabled === true, times };
  } catch {
    return DEFAULT_MEAL_NUDGES;
  }
}

export function parseWaterReminder(raw: string | null | undefined): WaterReminderPrefs {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== 'object') return DEFAULT_WATER_REMINDER;
    const every = Number(v.everyMinutes);
    const message = typeof v.message === 'string' && v.message.trim() ? v.message.trim().slice(0, MAX_MESSAGE) : DEFAULT_WATER_REMINDER.message;
    return {
      enabled: v.enabled === true,
      start: parseClock(v.start) ? v.start : DEFAULT_WATER_REMINDER.start,
      end: parseClock(v.end) ? v.end : DEFAULT_WATER_REMINDER.end,
      everyMinutes: Number.isFinite(every) && every >= MIN_INTERVAL ? Math.round(every) : DEFAULT_WATER_REMINDER.everyMinutes,
      message,
    };
  } catch {
    return DEFAULT_WATER_REMINDER;
  }
}

/**
 * The clock times of the water reminder, start to end inclusive. An end
 * earlier than the start runs past midnight (21:00 → 01:00).
 */
export function waterTimes(p: WaterReminderPrefs): { hour: number; minute: number }[] {
  const s = parseClock(p.start);
  const e = parseClock(p.end);
  if (!s || !e) return [];
  const step = Math.max(MIN_INTERVAL, p.everyMinutes);
  const startMin = s.hour * 60 + s.minute;
  let endMin = e.hour * 60 + e.minute;
  if (endMin < startMin) endMin += 24 * 60;
  const out: { hour: number; minute: number }[] = [];
  for (let t = startMin; t <= endMin && out.length < MAX_REMINDERS_A_DAY; t += step) {
    const m = t % (24 * 60);
    out.push({ hour: Math.floor(m / 60), minute: m % 60 });
  }
  return out;
}

export type PlannedNudge = { meal: MainMeal; at: Date };

/**
 * The meal nudges to schedule from `now`, NUDGE_DAYS_AHEAD days out. Today's
 * slots you have already logged are skipped — being asked "Lunch?" after you
 * logged lunch is the kind of noise that gets every reminder turned off.
 */
export function plannedNudges(
  p: MealNudgePrefs,
  now: Date,
  loggedToday: Set<string>,
  days = NUDGE_DAYS_AHEAD
): PlannedNudge[] {
  if (!p.enabled) return [];
  const out: PlannedNudge[] = [];
  for (let d = 0; d < days; d++) {
    for (const meal of MAIN_MEALS) {
      const c = parseClock(p.times[meal]);
      if (!c) continue;
      if (d === 0 && loggedToday.has(meal)) continue;
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, c.hour, c.minute, 0, 0);
      if (at.getTime() <= now.getTime()) continue;
      out.push({ meal, at });
    }
  }
  return out;
}

export function nudgeTitle(meal: MainMeal): string {
  return `${meal[0].toUpperCase()}${meal.slice(1)}?`;
}

export function nudgeBody(usual: string | null): string {
  return usual
    ? `USUAL logs ${usual}. SNAP takes a photo to sort later. Swipe away to skip.`
    : 'SNAP takes a photo to sort later. Swipe away to skip.';
}
