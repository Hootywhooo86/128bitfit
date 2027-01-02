import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS, emptyTally } from '@/lib/muscle-load';
import { rampFor } from './colour';
import data from './figure3d.json';
import { FRAME_COUNT, FRAME_H, drawFigure, frameWidth, muscleAtFrame, wrapFrame, type Pose } from './figure3d';

const POSES: Pose[] = ['stand', 'flex'];
const all = <T,>(f: (pose: Pose, frame: number) => T) =>
  POSES.flatMap((p) => Array.from({ length: FRAME_COUNT }, (_, i) => f(p, i)));
const coloured = (paths: { colour: string; d: string }[], level: 'light' | 'medium' | 'heavy') =>
  paths.filter((p) => rampFor(level).includes(p.colour));

describe('the 3D muscle figure', () => {
  it('has every pixel of every frame accounted for', () => {
    all((pose, i) => {
      const packed = data.poses[pose].frames[i];
      let n = 0;
      for (let k = 1; k < packed.length; k += 2) n += packed.charCodeAt(k) - 48;
      expect(n).toBe(frameWidth(pose) * FRAME_H);
    });
  });

  it('carries every muscle the app counts, and only those', () => {
    expect(data.materials.slice(0, MUSCLE_GROUPS.length).sort()).toEqual([...MUSCLE_GROUPS].sort());
  });

  it('is entirely grey with nothing logged', () => {
    all((pose, i) => {
      const paths = drawFigure(pose, i, emptyTally()).paths;
      for (const level of ['light', 'medium', 'heavy'] as const) expect(coloured(paths, level)).toEqual([]);
    });
  });

  it('shows each muscle from some angle once it is trained', () => {
    for (const m of MUSCLE_GROUPS) {
      const seen = all((pose, i) => coloured(drawFigure(pose, i, { [m]: 10 }).paths, 'heavy').length > 0);
      expect(seen.some(Boolean), m).toBe(true);
    }
  });

  it('uses the fixed colour for the count', () => {
    for (const [sets, level] of [[2, 'light'], [6, 'medium'], [9, 'heavy']] as const) {
      expect(coloured(drawFigure('stand', 0, { chest: sets }).paths, level).length).toBeGreaterThan(0);
    }
  });

  it('leaves no muscle grey, from any side, once every muscle is trained', () => {
    const tally = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 1]));
    // The shoe ramp and others are greys too, so only tones unique to untrained muscle count.
    const others = new Set((['skin', 'hair', 'shorts', 'shoe', 'sole'] as const).flatMap((p) => rampFor(p)));
    const greys = rampFor('muscle').filter((c) => !others.has(c));
    expect(greys.length).toBeGreaterThan(2);
    all((pose, i) => expect(drawFigure(pose, i, tally).paths.filter((p) => greys.includes(p.colour))).toEqual([]));
  });

  it('names the muscle under a tap, front and back', () => {
    expect(muscleAtFrame('stand', 0, 52, 66)).toBe('chest');
    expect(muscleAtFrame('stand', 0, 52, 160)).toBe('quadriceps');
    expect(muscleAtFrame('stand', FRAME_COUNT / 2, 52, 135)).toBe('glutes');
    expect(muscleAtFrame('stand', 0, 2, 2)).toBeNull();
  });

  it('turns past either end', () => {
    expect(wrapFrame(-1)).toBe(FRAME_COUNT - 1);
    expect(wrapFrame(FRAME_COUNT)).toBe(0);
  });
});
