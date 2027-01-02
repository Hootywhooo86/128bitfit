/**
 * What the 3D muscle man can wear, and how each piece is earned: by level or
 * by a trophy, so by training. All free, never sold. The starter pieces are
 * everyone's from the first day, with the game layer on or off.
 */
import type { TrophyId } from './trophies';

export type GearSlot = 'head' | 'face' | 'neck' | 'wrists' | 'belt' | 'feet';
export type GearId =
  | 'headband' | 'horned-helm' | 'wizard-hat' | 'crown'
  | 'beard' | 'goggles' | 'iron-jaw'
  | 'tooth' | 'chain' | 'skull-pendant'
  | 'wraps' | 'bracers' | 'spiked-cuffs'
  | 'rag-belt' | 'lifting-belt' | 'champion-belt'
  | 'boots' | 'squat-shoes' | 'iron-boots';

export type GearItem = { id: GearId; slot: GearSlot; name: string; level: number; trophy?: TrophyId };

export const GEAR_SLOTS: { slot: GearSlot; label: string }[] = [
  { slot: 'head', label: 'HEAD' },
  { slot: 'face', label: 'FACE' },
  { slot: 'neck', label: 'NECK' },
  { slot: 'wrists', label: 'WRISTS' },
  { slot: 'belt', label: 'BELT' },
  { slot: 'feet', label: 'FEET' },
];

/** `level` 1 with no trophy is a starter piece. */
export const GEAR: readonly GearItem[] = [
  { id: 'headband', slot: 'head', name: 'Headband', level: 1 },
  { id: 'horned-helm', slot: 'head', name: 'Horned helmet', level: 7 },
  { id: 'wizard-hat', slot: 'head', name: 'Wizard hat', level: 1, trophy: 'world-map' },
  { id: 'crown', slot: 'head', name: 'Crown', level: 1, trophy: 'boss-rush' },

  { id: 'beard', slot: 'face', name: 'Beard', level: 1 },
  { id: 'goggles', slot: 'face', name: 'Goggles', level: 4 },
  { id: 'iron-jaw', slot: 'face', name: 'Iron jaw', level: 13 },

  { id: 'tooth', slot: 'neck', name: 'Monster tooth', level: 1 },
  { id: 'chain', slot: 'neck', name: 'Steel chain', level: 1, trophy: 'iron-plate' },
  { id: 'skull-pendant', slot: 'neck', name: 'Skull pendant', level: 1, trophy: 'dungeon-crawler' },

  { id: 'wraps', slot: 'wrists', name: 'Wrist wraps', level: 1 },
  { id: 'bracers', slot: 'wrists', name: 'Iron bracers', level: 5 },
  { id: 'spiked-cuffs', slot: 'wrists', name: 'Spiked cuffs', level: 11 },

  { id: 'rag-belt', slot: 'belt', name: 'Ragged belt', level: 1 },
  { id: 'lifting-belt', slot: 'belt', name: 'Lifting belt', level: 3 },
  { id: 'champion-belt', slot: 'belt', name: 'Champion belt', level: 20 },

  { id: 'boots', slot: 'feet', name: 'Leather boots', level: 1 },
  { id: 'squat-shoes', slot: 'feet', name: 'Squat shoes', level: 2 },
  { id: 'iron-boots', slot: 'feet', name: 'Iron boots', level: 9 },
];

/** One piece per slot; a missing slot is bare. */
export type Worn = Partial<Record<GearSlot, GearId>>;

export const BARE: Worn = {};
/** The starter pieces together: what the Crawler style wears until you choose. */
export const STARTER: Worn = { head: 'headband', face: 'beard', neck: 'tooth', wrists: 'wraps', belt: 'rag-belt', feet: 'boots' };

export const gearItem = (id: string): GearItem | undefined => GEAR.find((g) => g.id === id);
export const isStarter = (g: GearItem) => g.level <= 1 && !g.trophy;

export type Earned = { level: number; trophies: ReadonlySet<TrophyId> };
export const isUnlocked = (g: GearItem, earned: Earned) => (g.trophy ? earned.trophies.has(g.trophy) : g.level <= earned.level);

/** New pieces from going up to `to`, and from trophies just earned. */
export const gearForLevels = (from: number, to: number) => GEAR.filter((g) => !g.trophy && g.level > from && g.level <= to);
export const gearForTrophies = (ids: readonly TrophyId[]) => GEAR.filter((g) => g.trophy && ids.includes(g.trophy));

/** A stored choice made safe: unknown pieces, or ones in the wrong slot, are dropped. */
export function parseWorn(raw: string | null | undefined): Worn | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const out: Worn = {};
    for (const { slot } of GEAR_SLOTS) {
      const id = (v as Record<string, unknown>)[slot];
      const g = typeof id === 'string' ? gearItem(id) : undefined;
      if (g?.slot === slot) out[slot] = g.id;
    }
    return out;
  } catch {
    return null;
  }
}
