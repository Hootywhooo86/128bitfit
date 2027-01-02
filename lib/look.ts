/**
 * The app's style: the plain one, or Crawler — a dungeon built of cracked
 * stone, with the muscle man dressed for it. Free, like every other look.
 *
 * It changes chrome and the figure's clothes only. What a colour means does
 * not change: the heat scale and over-target red are the same in both.
 *
 * Kept free of imports, like lib/accent.ts, so the theme can read it.
 */
import { useSyncExternalStore } from 'react';

export type AppLook = 'classic' | 'crawler';
export const LOOKS: AppLook[] = ['classic', 'crawler'];
export const LOOK_NAMES: Record<AppLook, string> = { classic: 'CLASSIC', crawler: 'CRAWLER' };
export const DEFAULT_LOOK: AppLook = 'classic';

export const isLook = (v: string | null | undefined): v is AppLook => LOOKS.includes(v as AppLook);

let look: AppLook = DEFAULT_LOOK;
let version = 0;
const listeners = new Set<() => void>();

export const currentLook = () => look;
export const isCrawler = () => look === 'crawler';
/** Bumped on every change, so cached styles know they are stale. */
export const lookVersion = () => version;

/** Applies a style now. Persisting it is the caller's job (db/look-settings). */
export function applyLook(next: AppLook): void {
  if (next === look) return;
  look = next;
  version++;
  for (const l of [...listeners]) l();
}

export function subscribeLook(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The current style, re-rendering the caller when it changes. */
export function useLook(): AppLook {
  return useSyncExternalStore(subscribeLook, currentLook, currentLook);
}
