/**
 * Draws what the muscle man wears over a baked frame of him.
 *
 * Each item is its own layer, already cut to what shows in front of the body
 * (scripts/build-gear.py), so putting one on is copying its pixels over. Kept
 * as the same packed runs as the body, so the same code paints and taps both.
 * Files are read only when an item is first worn.
 */
import { GEAR_SLOTS, type GearId, type Worn } from '@/lib/game/gear';
import MATERIALS_JSON from '@/lib/gear-layers/materials.json';

/** The body's materials, in the same places, then the gear's. */
export const MATERIALS = MATERIALS_JSON as string[];
/** How far a layer may reach past the frame on every side, for hats and horns. */
export const PAD = 20;

/** x, y, width, runs; or 0 when the item is out of sight. */
type Layer = [number, number, number, string] | 0;
type Layers = Record<string, Layer[]>;

/* eslint-disable @typescript-eslint/no-require-imports */
const FILES: Record<GearId, { figure: () => Layers; moves: () => Layers }> = {
  'headband': {
    figure: () => require('../gear-layers/headband.figure.json') as Layers,
    moves: () => require('../gear-layers/headband.moves.json') as Layers,
  },
  'horned-helm': {
    figure: () => require('../gear-layers/horned-helm.figure.json') as Layers,
    moves: () => require('../gear-layers/horned-helm.moves.json') as Layers,
  },
  'wizard-hat': {
    figure: () => require('../gear-layers/wizard-hat.figure.json') as Layers,
    moves: () => require('../gear-layers/wizard-hat.moves.json') as Layers,
  },
  'crown': {
    figure: () => require('../gear-layers/crown.figure.json') as Layers,
    moves: () => require('../gear-layers/crown.moves.json') as Layers,
  },
  'beard': {
    figure: () => require('../gear-layers/beard.figure.json') as Layers,
    moves: () => require('../gear-layers/beard.moves.json') as Layers,
  },
  'goggles': {
    figure: () => require('../gear-layers/goggles.figure.json') as Layers,
    moves: () => require('../gear-layers/goggles.moves.json') as Layers,
  },
  'iron-jaw': {
    figure: () => require('../gear-layers/iron-jaw.figure.json') as Layers,
    moves: () => require('../gear-layers/iron-jaw.moves.json') as Layers,
  },
  'tooth': {
    figure: () => require('../gear-layers/tooth.figure.json') as Layers,
    moves: () => require('../gear-layers/tooth.moves.json') as Layers,
  },
  'chain': {
    figure: () => require('../gear-layers/chain.figure.json') as Layers,
    moves: () => require('../gear-layers/chain.moves.json') as Layers,
  },
  'skull-pendant': {
    figure: () => require('../gear-layers/skull-pendant.figure.json') as Layers,
    moves: () => require('../gear-layers/skull-pendant.moves.json') as Layers,
  },
  'wraps': {
    figure: () => require('../gear-layers/wraps.figure.json') as Layers,
    moves: () => require('../gear-layers/wraps.moves.json') as Layers,
  },
  'bracers': {
    figure: () => require('../gear-layers/bracers.figure.json') as Layers,
    moves: () => require('../gear-layers/bracers.moves.json') as Layers,
  },
  'spiked-cuffs': {
    figure: () => require('../gear-layers/spiked-cuffs.figure.json') as Layers,
    moves: () => require('../gear-layers/spiked-cuffs.moves.json') as Layers,
  },
  'rag-belt': {
    figure: () => require('../gear-layers/rag-belt.figure.json') as Layers,
    moves: () => require('../gear-layers/rag-belt.moves.json') as Layers,
  },
  'lifting-belt': {
    figure: () => require('../gear-layers/lifting-belt.figure.json') as Layers,
    moves: () => require('../gear-layers/lifting-belt.moves.json') as Layers,
  },
  'champion-belt': {
    figure: () => require('../gear-layers/champion-belt.figure.json') as Layers,
    moves: () => require('../gear-layers/champion-belt.moves.json') as Layers,
  },
  'boots': {
    figure: () => require('../gear-layers/boots.figure.json') as Layers,
    moves: () => require('../gear-layers/boots.moves.json') as Layers,
  },
  'squat-shoes': {
    figure: () => require('../gear-layers/squat-shoes.figure.json') as Layers,
    moves: () => require('../gear-layers/squat-shoes.moves.json') as Layers,
  },
  'iron-boots': {
    figure: () => require('../gear-layers/iron-boots.figure.json') as Layers,
    moves: () => require('../gear-layers/iron-boots.moves.json') as Layers,
  },
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** Names an outfit, for caches. */
export const wornKey = (worn: Worn): string => GEAR_SLOTS.map(({ slot }) => worn[slot] ?? '').join();

export type Dressed = { packed: string; width: number; height: number; pad: number };

/**
 * One frame with everything worn on it, PAD wider on every side. With nothing
 * on it is the frame itself. `of` is a pose or an exercise.
 */
export function dress(packed: string, width: number, height: number, kind: 'figure' | 'moves', of: string, frame: number, worn: Worn): Dressed {
  const layers: Layer[] = [];
  for (const { slot } of GEAR_SLOTS) {
    const id = worn[slot];
    const l = id ? FILES[id][kind]()[of]?.[frame] : 0;
    if (l) layers.push(l);
  }
  if (layers.length === 0) return { packed, width, height, pad: 0 };
  const w = width + PAD * 2;
  const h = height + PAD * 2;
  const px = new Uint8Array(w * h);
  unpack(packed, width, px, w, PAD, PAD, false);
  for (const l of layers) if (l) unpack(l[3], l[2], px, w, l[0] + PAD, l[1] + PAD, true);
  return { packed: pack(px), width: w, height: h, pad: PAD };
}

function unpack(packed: string, width: number, to: Uint8Array, w: number, x0: number, y0: number, over: boolean) {
  let at = 0;
  for (let i = 0; i < packed.length; i += 2) {
    const value = packed.charCodeAt(i) - 48;
    const n = packed.charCodeAt(i + 1) - 48;
    if (value !== 0 || !over) {
      for (let k = at; k < at + n; k++) to[(y0 + Math.floor(k / width)) * w + x0 + (k % width)] = value;
    }
    at += n;
  }
}

const MAX_RUN = 200;

function pack(px: Uint8Array): string {
  const out: string[] = [];
  let i = 0;
  while (i < px.length) {
    const v = px[i];
    let end = i + 1;
    while (end < px.length && px[end] === v && end - i < MAX_RUN) end++;
    out.push(String.fromCharCode(48 + v, 48 + end - i));
    i = end;
  }
  return out.join('');
}
