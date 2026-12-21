import { getSetting, setSetting } from '@/db/settings-store';

/**
 * The two "feel" preferences: haptics and the app's own Reduce motion.
 *
 * Settings keys, so they export and restore with everything else:
 *
 *   fx_haptics         '1' or '0' — a small tap on a logged set, a record,
 *                      the end of a rest and a level-up. On by default.
 *   fx_reduce_motion   '1' or '0' — still frames instead of pixel animation,
 *                      on top of whatever the phone asks for. Off by default.
 *
 * Held in memory once read, because both are consulted on the logging path
 * and a settings read per tick is exactly the cost that path cannot pay.
 * Listeners let a toggle in Settings take effect on screens already open.
 */
export type FxPrefs = { haptics: boolean; reduceMotion: boolean };

export const FX_KEYS = { haptics: 'fx_haptics', reduceMotion: 'fx_reduce_motion' } as const;
export const DEFAULT_FX_PREFS: FxPrefs = { haptics: true, reduceMotion: false };

/** Absent means the default; only an explicit '0' or '1' moves off it. */
export function parseFxPrefs(raw: { haptics: string | null; reduceMotion: string | null }): FxPrefs {
  return {
    haptics: raw.haptics == null ? DEFAULT_FX_PREFS.haptics : raw.haptics !== '0',
    reduceMotion: raw.reduceMotion == null ? DEFAULT_FX_PREFS.reduceMotion : raw.reduceMotion === '1',
  };
}

let current: FxPrefs = DEFAULT_FX_PREFS;
let loading: Promise<FxPrefs> | null = null;
/** Bumped by every change, so a read that started before one cannot undo it. */
let edits = 0;
const listeners = new Set<(p: FxPrefs) => void>();

function publish(next: FxPrefs) {
  current = next;
  for (const l of listeners) l(next);
}

/** What is known right now — the defaults until the first read lands. */
export function fxPrefsNow(): FxPrefs {
  return current;
}

/** Reads the settings once per process; later calls share the answer. */
export function loadFxPrefs(): Promise<FxPrefs> {
  if (!loading) {
    const startedAt = edits;
    loading = Promise.all([getSetting(FX_KEYS.haptics), getSetting(FX_KEYS.reduceMotion)])
      .then(([haptics, reduceMotion]) => {
        if (edits === startedAt) publish(parseFxPrefs({ haptics, reduceMotion }));
        return current;
      })
      .catch(() => {
        // Unreadable settings keep the defaults, and the next call tries again.
        loading = null;
        return current;
      });
  }
  return loading;
}

export async function setFxPref<K extends keyof FxPrefs>(key: K, value: FxPrefs[K]): Promise<void> {
  edits++;
  publish({ ...current, [key]: value });
  await setSetting(FX_KEYS[key], value ? '1' : '0');
}

export function subscribeFxPrefs(fn: (p: FxPrefs) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Only for tests: forget what was read. */
export function resetFxPrefsForTest() {
  current = DEFAULT_FX_PREFS;
  loading = null;
  edits = 0;
  listeners.clear();
}
