import { beforeEach, describe, expect, it, vi } from 'vitest';

const played: string[] = [];
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-haptics', () => {
  const AndroidHaptics = { Confirm: 'confirm', Reject: 'reject', Long_Press: 'long-press', Virtual_Key: 'virtual-key' };
  return {
    AndroidHaptics,
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
    NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
    performAndroidHapticsAsync: async (t: string) => {
      // An old phone without CONFIRM: the wrapper must fall back.
      if (t === 'confirm' && old) throw new Error('not supported');
      played.push(t);
    },
    impactAsync: async () => undefined,
    notificationAsync: async () => undefined,
    selectionAsync: async () => undefined,
  };
});
let old = false;
const store = new Map<string, string>();
vi.mock('@/db/settings-store', () => ({
  getSetting: async (k: string) => store.get(k) ?? null,
  setSetting: async (k: string, v: string) => void store.set(k, v),
}));

const { haptic, HAPTIC_PATTERNS } = await import('./haptics');
const fx = await import('./fx-prefs');

const settle = async () => {
  await vi.runAllTimersAsync();
};

beforeEach(() => {
  vi.useFakeTimers();
  played.length = 0;
  old = false;
  store.clear();
  fx.resetFxPrefsForTest();
});

describe('haptics', () => {
  it('logs a set with one light tap, and a record with two', async () => {
    haptic('set');
    await settle();
    expect(played).toEqual(['confirm']);
    played.length = 0;
    haptic('pr');
    await settle();
    expect(played).toEqual(['confirm', 'confirm']);
  });

  it('does nothing at all with the setting off — not even the first tap of a launch', async () => {
    store.set('fx_haptics', '0');
    haptic('set');
    haptic('levelUp');
    await settle();
    expect(played).toEqual([]);
  });

  it('falls back to a tap every Android version has', async () => {
    old = true;
    haptic('set');
    await settle();
    expect(played).toEqual(['virtual-key']);
  });

  it('keeps every pattern short: no buzzing past a third of a second', () => {
    for (const steps of Object.values(HAPTIC_PATTERNS)) {
      expect(steps.length).toBeLessThanOrEqual(2);
      expect(steps.reduce((a, s) => a + s.afterMs, 0)).toBeLessThan(300);
    }
  });
});
