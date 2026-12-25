/**
 * The OS side of meal nudges and the water reminder. Times and wording are in
 * lib/nudges.ts.
 *
 * Watches: these are ordinary phone notifications on a vibrating channel, so
 * Wear OS and Galaxy Watch mirror them like any other app's — nothing is
 * marked phone-only. Whether one shows on the watch is the watch app's
 * per-app setting, which the settings screen points to.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getSetting, setSetting } from '@/db/settings-store';
import { getUsuals, loggedSlotsOn } from '@/db/quick-log-queries';
import { parseFast } from './fasting';
import { dayKey } from './fuel-day';
import { usualLabel } from './usual-meals';
import {
  nudgeBody,
  nudgeTitle,
  parseMealNudges,
  parseWaterReminder,
  plannedNudges,
  waterTimes,
  type MainMeal,
  type MealNudgePrefs,
  type WaterReminderPrefs,
} from './nudges';

export const MEAL_NUDGES_KEY = 'meal_nudges';
export const WATER_REMINDER_KEY = 'water_reminder';

const MEAL_CHANNEL = 'meal_nudges';
const WATER_CHANNEL = 'water_reminder';
export const MEAL_DATA_TYPE = 'meal_nudge';
const WATER_DATA_TYPE = 'water_reminder';
const WATER_TEST_TYPE = 'water_test';
const TIMER_ID = 'bitfit-snack-timer';
const TIMER_TYPE = 'snack_timer';
const CATEGORY_USUAL = 'meal_nudge_usual';
const CATEGORY_SNAP = 'meal_nudge_snap';
export const ACTION_USUAL = 'meal_usual';
export const ACTION_SNAP = 'meal_snap';

export type MealNudgeData = { type: typeof MEAL_DATA_TYPE; meal: MainMeal; day: string };

const onPhone = () => Platform.OS === 'android' || Platform.OS === 'ios';

export async function getMealNudges(): Promise<MealNudgePrefs> {
  return parseMealNudges(await getSetting(MEAL_NUDGES_KEY));
}

export async function getWaterReminder(): Promise<WaterReminderPrefs> {
  return parseWaterReminder(await getSetting(WATER_REMINDER_KEY));
}

let setup = false;
async function ensureSetup(): Promise<void> {
  if (setup) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(MEAL_CHANNEL, {
      name: 'Meal nudges',
      description: 'A nudge at your meal times, with your usual one tap away',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync(WATER_CHANNEL, {
      name: 'Water reminder',
      description: 'Your own reminder, at the times you chose',
      importance: Notifications.AndroidImportance.HIGH,
      enableVibrate: true,
      vibrationPattern: [0, 200, 120, 200],
      sound: 'default',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY_USUAL, [
    { identifier: ACTION_USUAL, buttonTitle: 'USUAL', options: { opensAppToForeground: true } },
    { identifier: ACTION_SNAP, buttonTitle: 'SNAP', options: { opensAppToForeground: true } },
  ]);
  await Notifications.setNotificationCategoryAsync(CATEGORY_SNAP, [
    { identifier: ACTION_SNAP, buttonTitle: 'SNAP', options: { opensAppToForeground: true } },
  ]);
  setup = true;
}

// Refreshes come from app start, resume and Fuel at once. Run them one after
// another, or one run's cancel deletes what the other just scheduled.
let queue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

/**
 * One honest sentence back when notifications are off. Only asks when `ask`
 * is set — from a switch you just turned on, never on app start.
 */
async function permission(ask: boolean): Promise<string | null> {
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return null;
  if (!ask) return 'Notifications are off for 128BIT FIT.';
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted
    ? null
    : 'Notifications are off for 128BIT FIT, so nothing can pop up. Turn them on in your phone’s settings.';
}

async function cancelOfType(type: string): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  for (const req of all) {
    if ((req.content.data as { type?: string } | undefined)?.type === type) {
      await Notifications.cancelScheduledNotificationAsync(req.identifier).catch(() => undefined);
    }
  }
}

/**
 * Re-plans the meal nudges from now: the next week, minus today's slots you
 * have already logged, each saying what your usual is today. Called when the
 * app opens or Fuel is shown and whenever the setting changes, so it stays
 * current without anything running in the background.
 */
export function refreshMealNudges(ask = false): Promise<string | null> {
  return oneAtATime(() => planMealNudges(new Date(), ask));
}

async function planMealNudges(now: Date, ask: boolean): Promise<string | null> {
  if (!onPhone()) return null;
  const prefs = await getMealNudges();
  await cancelOfType(MEAL_DATA_TYPE);
  if (!prefs.enabled) return null;
  const denied = await permission(ask);
  if (denied) return denied;
  await ensureSetup();

  const logged = await loggedSlotsOn(now);
  const usuals = await getUsuals(now);
  // Nobody wants "Lunch?" in the middle of a fast they chose to start.
  const fast = parseFast(await getSetting('fast'));
  const fastEnds = fast ? fast.startedAt + fast.hours * 3_600_000 : 0;
  for (const n of plannedNudges(prefs, now, logged)) {
    if (n.at.getTime() < fastEnds) continue;
    const usual = usuals[n.meal];
    const data: MealNudgeData = { type: MEAL_DATA_TYPE, meal: n.meal, day: dayKey(n.at) };
    await Notifications.scheduleNotificationAsync({
      identifier: `bitfit-meal-${data.day}-${n.meal}`,
      content: {
        title: nudgeTitle(n.meal),
        body: nudgeBody(usual ? usualLabel(usual, 3) : null),
        categoryIdentifier: usual ? CATEGORY_USUAL : CATEGORY_SNAP,
        data,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: MEAL_CHANNEL },
    });
  }
  return null;
}

/** Schedules the water reminder as repeating daily alarms, or clears it. */
export function refreshWaterReminder(ask = false): Promise<string | null> {
  return oneAtATime(() => planWaterReminder(ask));
}

async function planWaterReminder(ask: boolean): Promise<string | null> {
  if (!onPhone()) return null;
  const prefs = await getWaterReminder();
  await cancelOfType(WATER_DATA_TYPE);
  if (!prefs.enabled) return null;
  const denied = await permission(ask);
  if (denied) return denied;
  await ensureSetup();
  const times = waterTimes(prefs);
  for (let i = 0; i < times.length; i++) {
    await Notifications.scheduleNotificationAsync({
      identifier: `bitfit-water-${i}`,
      content: {
        title: 'Water',
        body: prefs.message,
        data: { type: WATER_DATA_TYPE },
        ...(Platform.OS === 'android' ? { vibrate: [0, 200, 120, 200] } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: times[i].hour,
        minute: times[i].minute,
        channelId: WATER_CHANNEL,
      },
    });
  }
  return null;
}

export async function saveMealNudges(p: MealNudgePrefs): Promise<string | null> {
  await setSetting(MEAL_NUDGES_KEY, JSON.stringify(p));
  return refreshMealNudges(true);
}

export async function saveWaterReminder(p: WaterReminderPrefs): Promise<string | null> {
  await setSetting(WATER_REMINDER_KEY, JSON.stringify(p));
  return refreshWaterReminder(true);
}

/** Fires the water reminder in five seconds, so you can see it reach your watch. */
export async function testWaterReminder(message: string): Promise<string | null> {
  if (!onPhone()) return 'Reminders only work on a phone.';
  const denied = await permission(true);
  if (denied) return denied;
  await ensureSetup();
  await Notifications.scheduleNotificationAsync({
    identifier: 'bitfit-water-test',
    content: { title: 'Water', body: message, data: { type: WATER_TEST_TYPE }, ...(Platform.OS === 'android' ? { vibrate: [0, 200, 120, 200] } : {}) },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: WATER_CHANNEL },
  });
  return null;
}

/** The ten-minute wait from the snack screen. It asks; it never tells you not to eat. */
export async function startSnackTimer(minutes: number): Promise<string | null> {
  if (!onPhone()) return 'Timers only work on a phone.';
  const denied = await permission(true);
  if (denied) return denied;
  await ensureSetup();
  await Notifications.scheduleNotificationAsync({
    identifier: TIMER_ID,
    content: { title: `${minutes} minutes up`, body: 'Still hungry? Then eat something.', data: { type: TIMER_TYPE } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: minutes * 60, channelId: WATER_CHANNEL },
  });
  return null;
}

/** Any of the water notifications: tapping one opens the snack screen. */
export function isWaterReminder(n: Notifications.Notification): boolean {
  const type = (n.request.content.data as { type?: string } | undefined)?.type;
  return type === WATER_DATA_TYPE || type === WATER_TEST_TYPE || type === TIMER_TYPE;
}

export function isMealNudge(n: Notifications.Notification): MealNudgeData | null {
  const d = n.request.content.data as Partial<MealNudgeData> | undefined;
  return d?.type === MEAL_DATA_TYPE && typeof d.meal === 'string' && typeof d.day === 'string'
    ? (d as MealNudgeData)
    : null;
}
