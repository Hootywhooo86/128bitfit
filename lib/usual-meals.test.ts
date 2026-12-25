import { describe, expect, it } from 'vitest';
import { remainingUsual, sameAsYesterday, slotForHour, usualFor, usualLabel, type UsualLogRow } from './usual-meals';

let n = 0;
const row = (day: string, name: string, meal = 'breakfast', extra: Partial<UsualLogRow> = {}): UsualLogRow => ({
  id: `l${++n}`,
  mealType: meal,
  day,
  loggedAt: Date.parse(`${day}T08:00:00Z`) + n,
  foodId: null,
  name,
  calories: 100,
  ...extra,
});

describe('usualFor', () => {
  it('has no usual on an empty log', () => {
    expect(usualFor('breakfast', [])).toBeNull();
  });

  it('needs three days, not three logs on one day', () => {
    const rows = [row('2026-12-01', 'Oats'), row('2026-12-01', 'Oats'), row('2026-12-01', 'Oats')];
    expect(usualFor('breakfast', rows)).toBeNull();
  });

  it('finds the repeated foods and leaves the one-offs out', () => {
    const rows = [
      row('2026-12-01', 'Oats'),
      row('2026-12-01', 'Coffee'),
      row('2026-12-02', 'Oats'),
      row('2026-12-02', 'Coffee'),
      row('2026-12-02', 'Banana'),
      row('2026-12-03', 'Oats'),
      row('2026-12-03', 'Coffee'),
    ];
    const u = usualFor('breakfast', rows)!;
    expect(u.items.map((i) => i.name).sort()).toEqual(['Coffee', 'Oats']);
    expect(u.calories).toBe(200);
    expect(u.slotDays).toBe(3);
  });

  it('drops a food eaten on fewer than half the days', () => {
    const days = ['01', '02', '03', '04', '05', '06', '07', '08'].map((d) => `2026-12-${d}`);
    const rows = days.map((d) => row(d, 'Eggs'));
    rows.push(row(days[0], 'Toast'), row(days[1], 'Toast'), row(days[2], 'Toast'));
    const u = usualFor('breakfast', rows)!;
    expect(u.items.map((i) => i.name)).toEqual(['Eggs']);
  });

  it('copies the most recent log of each food', () => {
    const rows = [row('2026-12-01', 'Oats'), row('2026-12-02', 'Oats'), row('2026-12-03', 'Oats')];
    expect(usualFor('breakfast', rows)!.items[0].logId).toBe(rows[2].id);
  });

  it('treats an AI food as the same one when only the portion wording changed', () => {
    const rows = [row('2026-12-01', 'Eggs (2 large)'), row('2026-12-02', 'eggs (2)'), row('2026-12-03', 'Eggs')];
    expect(usualFor('breakfast', rows)!.items).toHaveLength(1);
  });

  it('keeps other slots out', () => {
    const rows = ['01', '02', '03'].map((d) => row(`2026-12-${d}`, 'Wrap', 'lunch'));
    expect(usualFor('breakfast', rows)).toBeNull();
    expect(usualFor('lunch', rows)!.items[0].name).toBe('Wrap');
  });

  it('says unknown, not 0, when no calories are known', () => {
    const rows = ['01', '02', '03'].map((d) => row(`2026-12-${d}`, 'Tea', 'breakfast', { calories: null }));
    expect(usualFor('breakfast', rows)!.calories).toBeNull();
  });
});

describe('remainingUsual', () => {
  const u = usualFor(
    'breakfast',
    ['01', '02', '03'].flatMap((d) => [row(`2026-12-${d}`, 'Oats'), row(`2026-12-${d}`, 'Coffee')])
  )!;
  it('offers what is missing', () => {
    expect(remainingUsual(u, [])!.items).toHaveLength(2);
    const left = remainingUsual(u, ['custom:coffee'])!;
    expect(left.items.map((i) => i.name)).toEqual(['Oats']);
    expect(left.calories).toBe(100);
  });
  it('offers nothing when it is all there, or you ate something else', () => {
    expect(remainingUsual(u, ['custom:coffee', 'custom:oats'])).toBeNull();
    expect(remainingUsual(u, ['custom:pancakes'])).toBeNull();
  });
});

describe('labels and slots', () => {
  it('shortens long usuals', () => {
    const u = { meal: 'breakfast' as const, calories: 1, slotDays: 3, items: ['A', 'B', 'C', 'D'].map((name) => ({ key: name, logId: name, name, calories: 1, days: 3 })) };
    expect(usualLabel(u)).toBe('A, B + 2 more');
  });

  it('never picks snack for the usual button', () => {
    expect(slotForHour(7)).toBe('breakfast');
    expect(slotForHour(13)).toBe('lunch');
    expect(slotForHour(22)).toBe('dinner');
  });

  it('copies yesterday only into an empty slot', () => {
    const y = [{ mealType: 'breakfast', id: 1 }, { mealType: 'lunch', id: 2 }];
    expect(sameAsYesterday('breakfast', y, [])).toHaveLength(1);
    expect(sameAsYesterday('breakfast', y, [{ mealType: 'breakfast', id: 3 }])).toEqual([]);
  });
});
