import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { fxPrefsNow, loadFxPrefs } from './fx-prefs';

/**
 * Small taps for the moments that matter, and nothing else.
 *
 *   set     a set logged — the lightest tap there is, so a session of thirty
 *           sets never feels like being buzzed thirty times
 *   pr      a record — two quick confirms
 *   rest    the rest is over, with the app open (the lock-screen
 *           notification has its own vibration and its own setting)
 *   levelUp a level reached — confirm, then a firmer press
 *
 * Off with the Settings toggle (fx_haptics, lib/fx-prefs.ts). Never awaited by
 * a caller: a haptic that failed or is not supported is simply not felt, and
 * the set is saved either way.
 *
 * Android uses the view's haptic feedback (performHapticFeedback), which also
 * follows the phone's own "touch feedback" setting; iOS uses the Taptic engine.
 */
export type HapticMoment = 'set' | 'pr' | 'rest' | 'levelUp';

/** One pulse of a pattern: what to play, and how long after the previous one. */
export type HapticStep = { android: Haptics.AndroidHaptics; ios: IosHaptic; afterMs: number };
type IosHaptic =
  | { impact: Haptics.ImpactFeedbackStyle }
  | { notification: Haptics.NotificationFeedbackType }
  | 'selection';

const A = Haptics.AndroidHaptics;
const I = Haptics.ImpactFeedbackStyle;
const N = Haptics.NotificationFeedbackType;

export const HAPTIC_PATTERNS: Record<HapticMoment, HapticStep[]> = {
  set: [{ android: A.Confirm, ios: { impact: I.Light }, afterMs: 0 }],
  pr: [
    { android: A.Confirm, ios: { notification: N.Success }, afterMs: 0 },
    { android: A.Confirm, ios: { impact: I.Medium }, afterMs: 110 },
  ],
  rest: [
    { android: A.Long_Press, ios: { notification: N.Warning }, afterMs: 0 },
  ],
  levelUp: [
    { android: A.Confirm, ios: { notification: N.Success }, afterMs: 0 },
    { android: A.Long_Press, ios: { impact: I.Heavy }, afterMs: 160 },
  ],
};

/** Feedback types every Android version has, for when a newer one is missing. */
const ANDROID_FALLBACK: Partial<Record<Haptics.AndroidHaptics, Haptics.AndroidHaptics>> = {
  [A.Confirm]: A.Virtual_Key,
  [A.Reject]: A.Long_Press,
};

function play(step: HapticStep): Promise<void> {
  if (Platform.OS === 'android') {
    const fallback = ANDROID_FALLBACK[step.android];
    return Haptics.performAndroidHapticsAsync(step.android).catch(() =>
      fallback ? Haptics.performAndroidHapticsAsync(fallback) : undefined
    );
  }
  if (step.ios === 'selection') return Haptics.selectionAsync();
  if ('impact' in step.ios) return Haptics.impactAsync(step.ios.impact);
  return Haptics.notificationAsync(step.ios.notification);
}

const supported = () => Platform.OS === 'android' || Platform.OS === 'ios';

/**
 * Plays the moment's pattern if haptics are on. Returns at once; the pulses
 * follow on their own timers, so it is safe to call from a tap handler.
 */
export function haptic(moment: HapticMoment): void {
  if (!supported()) return;
  const fire = () => {
    if (!fxPrefsNow().haptics) return;
    let at = 0;
    for (const step of HAPTIC_PATTERNS[moment]) {
      at += step.afterMs;
      const go = () => void play(step).catch(() => undefined);
      if (at === 0) go();
      else setTimeout(go, at);
    }
  };
  // The preference is in memory after the first read; the very first haptic
  // of a launch waits the few milliseconds it takes, rather than buzzing
  // someone who turned them off.
  void loadFxPrefs().then(fire);
}
