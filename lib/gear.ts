/** What the muscle man has on right now. Held in memory, like the style and the accent. */
import { useSyncExternalStore } from 'react';
import { BARE, STARTER, type Worn } from './game/gear';
import { isCrawler, subscribeLook } from './look';

/** Null until something is chosen: then each style dresses him its own way. */
let chosen: Worn | null = null;
const listeners = new Set<() => void>();

export const currentGear = (): Worn => chosen ?? (isCrawler() ? STARTER : BARE);

export function applyGear(next: Worn | null): void {
  chosen = next;
  for (const l of [...listeners]) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  const off = subscribeLook(l);
  return () => {
    listeners.delete(l);
    off();
  };
}

export function useGear(): Worn {
  return useSyncExternalStore(subscribe, currentGear, currentGear);
}
