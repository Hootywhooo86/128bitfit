import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HEAT, rampFor } from '@/lib/muscle-figure/colour';
import { MUSCLE_GROUPS, tallyMuscleSets } from '@/lib/muscle-load';
import { moveFor, MOVES, plainName } from './moves';
import { heatPaint, movePaths, workedPaint } from './paint';
import { CRAWLER_FRAMES } from './crawler-frames';
import { playOrder } from './play';

const load = async (id: string) => (await import(`./frames/${id}.json`)).default;

describe('finding an animation', () => {
  it.each([
    'Barbell Bench Press', 'Cable Tricep Pushdown', 'Bayesian cable curl', 'Cable Crunch', 'Hack Squat', 'Hack Squat Calf Raise',
    'Romanian Deadlift', 'Front pulldown', 'Standing Calf Raise', 'Machine Bicep Curl', 'Pendulum squat', 'Machine Chest Press',
    'Horizontal Leg Press', 'Leverage Chest Press', 'Leverage Incline Chest Press', 'Wide-Grip Lat Pulldown', 'Leverage Shoulder Press',
    'Machine Chest Fly', 'Reverse Machine Flyes', "Farmer's Walk", 'Machine Shoulder Press', 'Chest supported single arm row', 'Leverage Iso Row',
  ])('has %s', (name) => expect(moveFor(name)).not.toBeNull());

  it.each([
    'Barbell Hack Squat', 'Leverage Decline Chest Press', 'Single Leg Press', 'Dumbbell Romanian Deadlift', 'Bodyweight Calf Raise',
    'Wide-Grip Pulldown Behind The Neck', 'Triceps Pushdown - Rope Attachment', 'Butterfly Stretch', '',
  ])('does not show a different exercise for %s', (name) => expect(moveFor(name)).toBeNull());

  it('gives each name to one animation, and ignores case and punctuation', () => {
    const names = MOVES.flatMap((m) => m.names.map(plainName));
    expect(new Set(names).size).toBe(names.length);
    expect(moveFor('FARMER\u2019S  walk')?.id).toBe('farmers-walk');
  });
});

describe('the frames', () => {
  it('has exactly one file per exercise', () => {
    const files = readdirSync(join(__dirname, 'frames')).map((f) => f.replace('.json', '')).sort();
    expect(files).toEqual(MOVES.map((m) => m.id).sort());
    const dressed = readdirSync(join(__dirname, 'frames-crawler')).map((f) => f.replace('.json', '')).sort();
    expect(dressed).toEqual(files);
    expect(Object.keys(CRAWLER_FRAMES).sort()).toEqual(files);
  });

  it.each(MOVES.map((m) => m.id))('%s unpacks to whole frames that move', async (id) => {
    const d = await load(id);
    expect([d.width, d.height]).toEqual([176, 168]);
    expect(d.frames).toHaveLength(8);
    expect(new Set(d.frames).size).toBe(8);
    for (const f of d.frames as string[]) {
      let n = 0;
      for (let i = 0; i < f.length; i += 2) {
        n += f.charCodeAt(i + 1) - 48;
        const v = f.charCodeAt(i) - 48;
        expect(v >= 0 && v <= d.materials.length * d.tones).toBe(true);
      }
      expect(n).toBe(d.width * d.height);
    }
  });

  it('plays a rep there and back, and a walk round', () => {
    expect(playOrder(4, false)).toEqual([0, 0, 0, 1, 2, 3, 3, 3, 2, 1]);
    expect(playOrder(4, true)).toEqual([0, 1, 2, 3]);
  });
});

describe('the colours', () => {
  const bench = (sets: number) =>
    tallyMuscleSets([{ completedSets: sets, primaryMuscles: ['chest'], secondaryMuscles: ['triceps'] }]);
  const chest = (sets: number) => heatPaint(bench(sets)).muscles.chest;

  it('go grey, yellow, orange, red as sets are ticked, and back as they are not', () => {
    const steps = [0, 1, 3, 4, 7, 8, 7, 3, 0].map(chest);
    const [none, light, medium, heavy] = [rampFor('muscle'), rampFor('light'), rampFor('medium'), rampFor('heavy')];
    expect(steps).toEqual([none, light, light, medium, medium, heavy, medium, light, none]);
  });

  it('count a helping muscle by half, as the map does', () => {
    expect(heatPaint(bench(4)).muscles.triceps).toEqual(rampFor('light'));
    expect(heatPaint(bench(8)).muscles.triceps).toEqual(rampFor('medium'));
  });

  it('reach the drawing', async () => {
    const d = await load('bench-press');
    const used = (sets: number) => new Set(movePaths(d, 0, heatPaint(bench(sets))).map((p) => p.colour));
    expect(rampFor('heavy').some((c) => used(8).has(c))).toBe(true);
    expect(rampFor('heavy').some((c) => used(3).has(c))).toBe(false);
  });

  it('use the accent, never the heat scale, outside a workout', () => {
    const p = workedPaint(['Chest'], ['triceps'], '#a78bfa');
    expect(p.muscles.calves).toEqual(rampFor('muscle'));
    expect(p.muscles.chest).not.toEqual(p.muscles.triceps);
    const heat = Object.keys(HEAT).flatMap((h) => rampFor(h as keyof typeof HEAT));
    for (const m of MUSCLE_GROUPS) for (const c of p.muscles[m]) expect(heat).not.toContain(c);
  });
});
