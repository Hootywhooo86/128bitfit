/**
 * Handles taps on the meal nudges and the water reminder, and keeps both
 * scheduled. Mounted once inside the database provider; draws nothing.
 *
 * USUAL logs your usual for that meal and says what it logged. SNAP opens the
 * camera. The water reminder opens the snack screen.
 */
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { useDb } from '@/db/DatabaseProvider';
import { logUsualFromOutside } from '@/db/quick-log-queries';
import { parseDayKey } from '@/lib/fuel-day';
import {
  ACTION_SNAP,
  ACTION_USUAL,
  isMealNudge,
  isWaterReminder,
  refreshMealNudges,
  refreshWaterReminder,
} from '@/lib/nudge-notifications';
import { say } from '@/lib/say';

async function respond(resp: Notifications.NotificationResponse): Promise<void> {
  const water = isWaterReminder(resp.notification);
  const meal = isMealNudge(resp.notification);
  if (!water && !meal) return;
  // Taken here, so a later app start does not answer the same tap again.
  Notifications.clearLastNotificationResponse();
  // Android leaves the notification up after a button press.
  void Notifications.dismissNotificationAsync(resp.notification.request.identifier).catch(() => undefined);

  if (!meal) {
    router.push('/fuel/snack-check');
    return;
  }
  if (resp.actionIdentifier === ACTION_SNAP) {
    router.push(`/fuel/snap?meal=${meal.meal}&day=${meal.day}`);
    return;
  }
  if (resp.actionIdentifier === ACTION_USUAL) {
    try {
      say((await logUsualFromOutside(meal.meal, parseDayKey(meal.day) ?? new Date())).message);
    } catch (e) {
      say(`Could not log it: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  router.push('/(tabs)/fuel');
}

export function NudgeResponder() {
  const { ready } = useDb();

  useEffect(() => {
    if (!ready || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return;

    const sub = Notifications.addNotificationResponseReceivedListener((r) => void respond(r));
    // The tap that started the app arrived before this listener existed.
    const last = Notifications.getLastNotificationResponse();
    // Wait for the navigator to mount before sending it anywhere.
    const cold = last ? setTimeout(() => void respond(last), 400) : null;

    // A failure here has nobody to tell; the settings screen reports its own.
    const refresh = () => void refreshMealNudges().catch(() => undefined);
    refresh();
    void refreshWaterReminder().catch(() => undefined);
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      sub.remove();
      app.remove();
      if (cold) clearTimeout(cold);
    };
  }, [ready]);

  return null;
}
