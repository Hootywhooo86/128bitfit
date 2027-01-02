import { afterEach, describe, expect, it } from 'vitest';
import { FLOOR_LINES, lineFor, LINES } from './crawler-lines';
import { applyLook, lookVersion } from './look';
import { MUSCLE_GROUPS, type MuscleTally } from './muscle-load';
import { drawFigure } from './muscle-figure/figure3d';
import { HEAT, rampFor } from './muscle-figure/colour';
import { colors, muscleHeat, themedStyles } from './theme';

afterEach(() => applyLook('classic'));
const all = (n: number) => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, n])) as MuscleTally;

describe('the Crawler style', () => {
  it('repaints the chrome and puts it back', () => {
    const s = themedStyles(() => ({ box: { color: colors.surface } }));
    const before = s.box.color;
    applyLook('crawler');
    expect(s.box.color).not.toBe(before);
    applyLook('classic');
    expect(s.box.color).toBe(before);
  });

  it('only counts a real change', () => {
    const v = lookVersion();
    applyLook('classic');
    expect(lookVersion()).toBe(v);
  });

  it('leaves every colour that means something alone', () => {
    const was = [colors.danger, colors.accent, ...Object.values(HEAT), rampFor('heavy').join()];
    applyLook('crawler');
    expect([colors.danger, colors.accent, ...Object.values(HEAT), rampFor('heavy').join()]).toEqual(was);
    expect(muscleHeat.heavy).toBe(HEAT.heavy);
  });

  it('dresses the figure, and every muscle still shows its sets from some side', () => {
    const classic = drawFigure('stand', 0, all(0)).paths;
    applyLook('crawler');
    expect(drawFigure('stand', 0, all(0)).paths).not.toEqual(classic);
    for (const m of MUSCLE_GROUPS) {
      const seen = Array.from({ length: 16 }, (_, f) => drawFigure('stand', f, { [m]: 9 }).paths).some((paths) =>
        paths.some((p) => rampFor('heavy').includes(p.colour))
      );
      expect(seen, m).toBe(true);
    }
  });
});

describe('the dungeon’s lines', () => {
  const lines = [...Object.values(LINES).flat(), ...FLOOR_LINES];
  it('never talk about eating less, weight, fasting or pain', () => {
    for (const l of lines) expect(l).not.toMatch(/diet|calorie|skinny|fat\b|weight|fast(ing)?\b|lean|skip|pain|hurt|lazy|weak|\d/i);
  });
  it('hold for a day, then change', () => {
    expect(lineFor(LINES.home, new Date(2027, 0, 2, 1))).toBe(lineFor(LINES.home, new Date(2027, 0, 2, 23)));
    expect(lineFor(LINES.home, new Date(2027, 0, 2))).not.toBe(lineFor(LINES.home, new Date(2027, 0, 3)));
  });
});
