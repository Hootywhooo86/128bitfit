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
import { runsToPaths, type Paths } from '@/lib/muscle-figure/figure3d';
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

export function movePaths(data: MoveFrames, frame: number, paint: MovePaint): Paths {
  const ramps = data.materials.map((name) =>
    name === 'line' ? null : (paint.muscles[name as MuscleGroup] ?? rampFor(name as Paint))
  );
  return runsToPaths(data.frames[frame], data.width, data.tones, ramps);
}
