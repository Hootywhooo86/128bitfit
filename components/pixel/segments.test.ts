import { describe, expect, it } from 'vitest';
import { shade } from '@/lib/theme';
import { litSegments } from './segments';

describe('litSegments', () => {
  it('lights nothing for zero or a non-number', () => {
    expect(litSegments(0, 20)).toBe(0);
    expect(litSegments(-5, 20)).toBe(0);
    expect(litSegments(NaN, 20)).toBe(0);
  });

  it('never hides a small real amount', () => {
    expect(litSegments(0.5, 20)).toBe(1);
  });

  it('never shows nearly-done as done', () => {
    expect(litSegments(99.4, 20)).toBe(19);
    expect(litSegments(100, 20)).toBe(20);
    expect(litSegments(140, 20)).toBe(20);
  });

  it('rounds to the nearest block in between', () => {
    expect(litSegments(50, 20)).toBe(10);
    expect(litSegments(52, 20)).toBe(10);
    expect(litSegments(53, 20)).toBe(11);
  });
});

describe('shade', () => {
  it('mixes toward black', () => {
    expect(shade('#ffffff', 0.5)).toBe('#808080');
    expect(shade('#ffffff', 0)).toBe('#ffffff');
    expect(shade('#4be0c8', 1)).toBe('#000000');
  });

  it('leaves anything that is not a 6-digit hex alone', () => {
    expect(shade('transparent', 0.5)).toBe('transparent');
  });
});
