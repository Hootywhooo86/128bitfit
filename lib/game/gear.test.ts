import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { applyGear, currentGear } from '@/lib/gear';
import { applyLook } from '@/lib/look';
import { MUSCLE_GROUPS, emptyTally } from '@/lib/muscle-load';
import { MOVES } from '@/lib/exercise-moves/moves';
import { rampFor } from '@/lib/muscle-figure/colour';
import { dress, MATERIALS, PAD } from '@/lib/muscle-figure/dress';
import figure from '@/lib/muscle-figure/figure3d.json';
import { drawFigure, FRAME_H, muscleAtFrame } from '@/lib/muscle-figure/figure3d';
import { guySvg } from '@/lib/widget-model';
import { BARE, GEAR, GEAR_SLOTS, gearForLevels, gearForTrophies, isStarter, isUnlocked, parseWorn, STARTER, type Worn } from './gear';
import { TROPHIES } from './trophies';

const LAYERS = join(__dirname, '..', 'gear-layers');
const read = (f: string) => JSON.parse(readFileSync(join(LAYERS, f), 'utf8'));
const length = (runs: string) => [...runs].reduce((n, _, i) => n + (i % 2 ? runs.charCodeAt(i) - 48 : 0), 0);

afterEach(() => {
  applyGear(null);
  applyLook('classic');
});

describe('earning gear', () => {
  const nobody = { level: 1, trophies: new Set<never>() };
  it('gives everyone a full starter set, one piece a slot', () => {
    for (const { slot } of GEAR_SLOTS) expect(GEAR.filter((g) => g.slot === slot && isStarter(g)).map((g) => g.id)).toEqual([STARTER[slot]]);
    expect(GEAR.filter((g) => isUnlocked(g, nobody)).every(isStarter)).toBe(true);
  });
  it('opens everything else by a level or a real trophy', () => {
    for (const g of GEAR.filter((x) => !isStarter(x))) {
      expect(g.trophy ? TROPHIES.some((t) => t.id === g.trophy) : g.level > 1, g.id).toBe(true);
      expect(isUnlocked(g, { level: 99, trophies: new Set(TROPHIES.map((t) => t.id)) })).toBe(true);
      // A level alone never opens a trophy piece.
      expect(isUnlocked(g, { level: 99, trophies: new Set() })).toBe(!g.trophy);
    }
  });
  it('announces each piece once, by the way it is earned', () => {
    expect(gearForLevels(1, 99).length + gearForTrophies(TROPHIES.map((t) => t.id)).length).toBe(GEAR.filter((g) => !isStarter(g)).length);
    expect(gearForLevels(3, 4).map((g) => g.id)).toEqual(['goggles']);
  });
  it('drops what it does not know from a stored outfit', () => {
    expect(parseWorn('{"head":"crown","belt":"crown","feet":"jetpack","x":1}')).toEqual({ head: 'crown' });
    expect(parseWorn('{}')).toEqual({});
    for (const bad of [null, '', 'nope', '[]', '3']) expect(parseWorn(bad)).toBeNull();
  });
  it('lets each style dress him until something is chosen, even nothing', () => {
    expect(currentGear()).toBe(BARE);
    applyLook('crawler');
    expect(currentGear()).toBe(STARTER);
    applyGear({});
    expect(currentGear()).toEqual({});
  });
});

describe('the layers', () => {
  it('exist for every item, pose, exercise and frame, and stay inside the room for them', () => {
    const files = GEAR.flatMap((g) => [`${g.id}.figure.json`, `${g.id}.moves.json`]);
    expect(readdirSync(LAYERS).sort()).toEqual([...files, 'materials.json'].sort());
    for (const g of GEAR) {
      for (const kind of ['figure', 'moves'] as const) {
        const d = read(`${g.id}.${kind}.json`) as Record<string, ([number, number, number, string] | 0)[]>;
        expect(Object.keys(d).sort()).toEqual(kind === 'figure' ? ['flex', 'stand'] : MOVES.map((m) => m.id).sort());
        for (const [of, frames] of Object.entries(d)) {
          expect(frames).toHaveLength(kind === 'figure' ? 16 : 8);
          const [w, h] = kind === 'figure' ? [figure.poses[of as 'stand'].width, FRAME_H] : [176, 168];
          for (const l of frames) {
            if (!l) continue;
            const rows = length(l[3]) / l[2];
            expect(Number.isInteger(rows), `${g.id} ${of}`).toBe(true);
            expect(l[0] >= -PAD && l[1] >= -PAD && l[0] + l[2] <= w + PAD && l[1] + rows <= h + PAD, `${g.id} ${of}`).toBe(true);
          }
        }
      }
    }
  });
  it('number the body the way the body and every exercise do', () => {
    expect(MATERIALS.slice(0, figure.materials.length)).toEqual(figure.materials);
    for (const m of MOVES) {
      const own = JSON.parse(readFileSync(join(__dirname, '..', 'exercise-moves', 'frames', `${m.id}.json`), 'utf8')).materials;
      expect(MATERIALS.slice(0, own.length), m.id).toEqual(own);
    }
  });
  it('are small enough to ship', () => {
    const bytes = readdirSync(LAYERS).reduce((n, f) => n + statSync(join(LAYERS, f)).size, 0);
    expect(bytes).toBeLessThan(3_000_000);
  });
});

describe('wearing it', () => {
  const plain = figure.poses.stand.frames[0];
  it('is the plain frame with nothing on', () => {
    expect(dress(plain, 128, FRAME_H, 'figure', 'stand', 0, {})).toEqual({ packed: plain, width: 128, height: FRAME_H, pad: 0 });
  });
  it('keeps every pixel of a wider frame', () => {
    const d = dress(plain, 128, FRAME_H, 'figure', 'stand', 0, STARTER);
    expect(d.packed).not.toBe(plain);
    expect(length(d.packed)).toBe((128 + PAD * 2) * (FRAME_H + PAD * 2));
  });
  it('never hides a muscle’s sets, whatever he wears', () => {
    const heavy = rampFor('heavy');
    for (let i = 0; i < 4; i++) {
      const worn = Object.fromEntries(
        GEAR_SLOTS.map(({ slot }) => {
          const of = GEAR.filter((g) => g.slot === slot);
          return [slot, of[i % of.length].id];
        })
      ) as Worn;
      for (const m of MUSCLE_GROUPS) {
        const seen = Array.from({ length: 16 }, (_, f) => drawFigure('stand', f, { [m]: 9 }, worn)).some((d) => d.paths.some((p) => heavy.includes(p.colour)));
        expect(seen, `${m} under ${Object.values(worn).join()}`).toBe(true);
      }
    }
  });
  it('still finds the muscle under a tap', () => {
    expect(muscleAtFrame('stand', 0, 52, 66, STARTER)).toBe('chest');
    expect(muscleAtFrame('stand', 0, 2, 2, STARTER)).toBeNull();
  });
});

describe('the muscle man widget', () => {
  it('is grey with nothing trained, and coloured by the count', () => {
    const has = (svg: string, level: 'light' | 'medium' | 'heavy') => rampFor(level).some((c) => svg.includes(`"${c}"`));
    const none = guySvg(emptyTally(), 0, false);
    for (const level of ['light', 'medium', 'heavy'] as const) expect(has(none, level)).toBe(false);
    expect(has(guySvg({ ...emptyTally(), chest: 9 }, 0, false), 'heavy')).toBe(true);
  });
  it('wears his gear, turns, and shows both sides when wide', () => {
    const bare = guySvg(emptyTally(), 0, false);
    expect(guySvg(emptyTally(), 4, false)).not.toBe(bare);
    applyGear({ head: 'crown' });
    expect(guySvg(emptyTally(), 0, false)).not.toBe(bare);
    expect(guySvg(emptyTally(), 0, true).match(/<g /g)).toHaveLength(2);
  });
});
