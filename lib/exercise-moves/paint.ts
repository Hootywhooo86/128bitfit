/**
 * What colour each muscle is in an exercise animation, and the drawing of a
 * frame in those colours.
 *
 * Two palettes, never mixed. In a workout the fixed heat scale counts the sets
 * ticked, exactly as the muscle map does. Outside one there are no sets to
 * count, so the accent says which muscles the exercise works.
 */
import { currentLook } from '@/lib/look';
import { blend, rampFor, rampOf, type Paint } from '@/lib/muscle-figure/colour';
import type { Worn } from '@/lib/game/gear';
import { dress, MATERIALS } from '@/lib/muscle-figure/dress';
import { runsToPaths, type Drawn } from '@/lib/muscle-figure/figure3d';
import { loadLevel, MUSCLE_GROUPS, type MuscleGroup, type MuscleTally } from '@/lib/muscle-load';

export type MovePaint = { key: string; muscles: Record<MuscleGroup, string[]> };

export type MoveFrames = { width: number; height: number; tones: number; materials: string[]; frames: string[] };

const build = (key: string, ramp: (m: MuscleGroup) => string[]): MovePaint => ({
  key: `${currentLook()}:${key}`,
  muscles: Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, ramp(m)])) as Record<MuscleGroup, string[]>,
});

export function heatPaint(tally: MuscleTally): MovePaint {
  const level = (m: MuscleGroup) => loadLevel(tally[m]);
  return build(`heat:${MUSCLE_GROUPS.map(level).join()}`, (m) => rampFor(level(m) === 'none' ? 'muscle' : (level(m) as Paint)));
}

export function workedPaint(primary: readonly string[], secondary: readonly string[], accent: string): MovePaint {
  const has = (list: readonly string[], m: string) => list.some((x) => x.trim().toLowerCase() === m);
  const role = (m: MuscleGroup) => (has(primary, m) ? 2 : has(secondary, m) ? 1 : 0);
  const main = rampOf(accent);
  const helper = rampOf(blend('#3a3a3a', accent, 0.42));
  return build(`${accent}:${MUSCLE_GROUPS.map(role).join('')}`, (m) => [rampFor('muscle'), helper, main][role(m)]);
}

/** A frame of a movement in what he has on, reaching `pad` past its edges. */
export function moveDrawn(id: string, data: MoveFrames, frame: number, paint: MovePaint, worn: Worn): Drawn {
  const d = dress(data.frames[frame], data.width, data.height, 'moves', id, frame, worn);
  return { paths: runsToPaths(d.packed, d.width, data.tones, rampsFor(MATERIALS, paint)), width: d.width, height: d.height, pad: d.pad };
}

function rampsFor(materials: string[], paint: MovePaint) {
  return materials.map((name) =>
    name === 'line' ? null : (paint.muscles[name as MuscleGroup] ?? rampFor(name as Paint))
  );
}
