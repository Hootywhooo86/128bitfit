import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
let reads = 0;
vi.mock('@/db/settings-store', () => ({
  getSetting: async (k: string) => {
    reads++;
    return store.get(k) ?? null;
  },
  setSetting: async (k: string, v: string) => void store.set(k, v),
}));

const fx = await import('./fx-prefs');

beforeEach(() => {
  store.clear();
  reads = 0;
  fx.resetFxPrefsForTest();
});

describe('fx prefs', () => {
  it('defaults to haptics on and the app’s own Reduce motion off', async () => {
    expect(fx.fxPrefsNow()).toEqual({ haptics: true, reduceMotion: false });
    expect(await fx.loadFxPrefs()).toEqual({ haptics: true, reduceMotion: false });
  });

  it('only an explicit value moves off the default', () => {
    expect(fx.parseFxPrefs({ haptics: '0', reduceMotion: '1' })).toEqual({ haptics: false, reduceMotion: true });
    expect(fx.parseFxPrefs({ haptics: 'junk', reduceMotion: 'junk' })).toEqual({ haptics: true, reduceMotion: false });
  });

  it('reads the settings once, then answers from memory', async () => {
    store.set('fx_haptics', '0');
    await fx.loadFxPrefs();
    await fx.loadFxPrefs();
    expect(reads).toBe(2); // two keys, one read each
    expect(fx.fxPrefsNow().haptics).toBe(false);
  });

  it('saves a change under its settings key, so it exports and restores', async () => {
    await fx.setFxPref('reduceMotion', true);
    await fx.setFxPref('haptics', false);
    expect(store.get('fx_reduce_motion')).toBe('1');
    expect(store.get('fx_haptics')).toBe('0');
  });

  it('tells open screens, and a slow first read never undoes a change made meanwhile', async () => {
    const seen: boolean[] = [];
    fx.subscribeFxPrefs((p) => seen.push(p.reduceMotion));
    store.set('fx_reduce_motion', '0');
    const pending = fx.loadFxPrefs();
    await fx.setFxPref('reduceMotion', true);
    await pending;
    expect(fx.fxPrefsNow().reduceMotion).toBe(true);
    expect(seen).toEqual([true]);
  });
});
