import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MEAL_NUDGES,
  DEFAULT_WATER_REMINDER,
  parseMealNudges,
  parseWaterReminder,
  plannedNudges,
  shiftClock,
  waterTimes,
} from './nudges';

describe('meal nudges', () => {
  it('are off by default and on bad input', () => {
    expect(parseMealNudges(null).enabled).toBe(false);
    expect(parseMealNudges('garbage')).toEqual(DEFAULT_MEAL_NUDGES);
  });

  it('keeps a meal switched off and rejects a bad time', () => {
    const p = parseMealNudges(JSON.stringify({ enabled: true, times: { breakfast: null, lunch: '25:00', dinner: '19:15' } }));
    expect(p.times).toEqual({ breakfast: null, lunch: '12:30', dinner: '19:15' });
  });

  it('plans nothing when off', () => {
    expect(plannedNudges(DEFAULT_MEAL_NUDGES, new Date(2026, 0, 1, 6), new Set())).toEqual([]);
  });

  it('skips past times and slots already logged today', () => {
    const p = { ...DEFAULT_MEAL_NUDGES, enabled: true };
    const now = new Date(2026, 0, 1, 10, 0);
    const out = plannedNudges(p, now, new Set(['lunch']), 2);
    const today = out.filter((n) => n.at.getDate() === 1).map((n) => n.meal);
    expect(today).toEqual(['dinner']);
    expect(out.filter((n) => n.at.getDate() === 2).map((n) => n.meal)).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(out.every((n) => n.at > now)).toBe(true);
  });
});

describe('water reminder', () => {
  it('is off by default with the user’s message', () => {
    expect(parseWaterReminder(null)).toEqual(DEFAULT_WATER_REMINDER);
    expect(DEFAULT_WATER_REMINDER.message).toMatch(/water/i);
  });

  it('never goes under 30 minutes and trims the message', () => {
    const p = parseWaterReminder(JSON.stringify({ enabled: true, everyMinutes: 5, message: '  x'.padEnd(200, 'y') }));
    expect(p.everyMinutes).toBe(60);
    expect(p.message.length).toBeLessThanOrEqual(80);
  });

  it('lists start to end inclusive', () => {
    const t = waterTimes({ ...DEFAULT_WATER_REMINDER, start: '19:30', end: '22:30', everyMinutes: 60 });
    expect(t).toEqual([
      { hour: 19, minute: 30 },
      { hour: 20, minute: 30 },
      { hour: 21, minute: 30 },
      { hour: 22, minute: 30 },
    ]);
  });

  it('runs past midnight', () => {
    const t = waterTimes({ ...DEFAULT_WATER_REMINDER, start: '23:00', end: '01:00', everyMinutes: 60 });
    expect(t.map((x) => x.hour)).toEqual([23, 0, 1]);
  });

  it('caps how many a day', () => {
    expect(waterTimes({ ...DEFAULT_WATER_REMINDER, start: '00:00', end: '23:59', everyMinutes: 30 })).toHaveLength(24);
  });
});

describe('shiftClock', () => {
  it('wraps at midnight both ways', () => {
    expect(shiftClock('00:05', -15)).toBe('23:50');
    expect(shiftClock('23:50', 15)).toBe('00:05');
  });
});
