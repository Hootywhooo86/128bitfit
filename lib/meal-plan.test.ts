import { describe, expect, it } from 'vitest';
import {
  addRecipesToGrocery,
  parseGrocery,
  parsePlan,
  planVsTargets,
  planVsTargetsLine,
  weekKeys,
} from './meal-plan';

describe('parsePlan', () => {
  it("reads bitrecipe's plan.days and drops anything malformed", () => {
    expect(
      parsePlan({ plan: { days: { '2026-12-15': ['r1', 'r2'], '2026-12-16': [], bad: ['x'], '2026-12-17': 'r3', '2026-12-18': ['', 4, 'r4'] } } })
    ).toEqual({ '2026-12-15': ['r1', 'r2'], '2026-12-18': ['r4'] });
    expect(parsePlan(null)).toEqual({});
    expect(parsePlan({ plan: null })).toEqual({});
  });
});

describe('weekKeys', () => {
  it('runs Monday to Sunday around today', () => {
    expect(weekKeys(new Date('2026-12-15T20:00:00'))).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20',
    ]);
    expect(weekKeys(new Date('2026-12-20T23:30:00'))[0]).toBe('2026-12-14');
  });
});

describe('planVsTargets', () => {
  const week = weekKeys(new Date('2026-12-15T12:00:00'));
  const recipes = new Map([
    ['chili', { title: 'Chili' }],
    ['salad', { title: 'Salad' }],
    ['pie', { title: 'Pie' }],
  ]);
  const base = { week, recipes, kcalTarget: 2400, proteinTarget: 180 };

  it('says nothing is planned rather than showing zero', () => {
    const p = planVsTargets({ ...base, plan: {}, nutrition: new Map() });
    expect(p).toEqual({ status: 'empty' });
    expect(planVsTargetsLine(p)).toBe('Nothing planned this week.');
  });

  it('counts only recipes with nutrition and names the rest', () => {
    const p = planVsTargets({
      ...base,
      plan: { '2026-12-14': ['chili', 'pie'], '2026-12-15': ['salad'], '2026-12-16': ['pie'] },
      nutrition: new Map([
        ['chili', { calories: 700, protein: 45 }],
        ['salad', { calories: 300, protein: null }],
      ]),
    });
    // Salad's protein is unknown, so an average would understate it: say so instead.
    expect(p).toEqual({
      status: 'ok',
      days: 2,
      avgKcal: 500,
      avgProtein: null,
      proteinUnknown: ['Salad'],
      kcalTarget: 2400,
      proteinTarget: 180,
      missing: ['Pie'],
    });
    expect(planVsTargetsLine(p)).toContain('Not counted (no nutrition): Pie.');
    expect(planVsTargetsLine(p)).toContain('protein unknown (no protein for Salad)');
  });

  it('averages protein when every counted recipe knows it', () => {
    const p = planVsTargets({
      ...base,
      plan: { '2026-12-14': ['chili'], '2026-12-15': ['salad'] },
      nutrition: new Map([
        ['chili', { calories: 700, protein: 45 }],
        ['salad', { calories: 300, protein: 15 }],
      ]),
    });
    expect(p).toMatchObject({ status: 'ok', avgProtein: 30, proteinUnknown: [] });
    expect(planVsTargetsLine(p)).toContain('30 g protein of 180 g');
  });

  it('with no nutrition at all, says so instead of averaging', () => {
    const p = planVsTargets({ ...base, plan: { '2026-12-14': ['pie'] }, nutrition: new Map() });
    expect(p).toEqual({ status: 'no-nutrition', missing: ['Pie'] });
  });

  it('ignores days outside the week and recipes that no longer exist', () => {
    const p = planVsTargets({ ...base, plan: { '2026-12-01': ['chili'], '2026-12-14': ['gone'] }, nutrition: new Map() });
    expect(p).toEqual({ status: 'empty' });
  });
});

describe('grocery list', () => {
  it("keeps everything already on bitrecipe's list, including fields bitfit doesn't know", () => {
    const list = parseGrocery({ entries: [{ rid: 'chili', servings: 6, skip: ['i1'] }], manual: [{ id: 'm', text: 'coffee' }], checked: { 'm:m': true }, shareBook: 'b1' });
    const { list: out, added } = addRecipesToGrocery(list, [
      { id: 'chili', servings: 4 },
      { id: 'salad', servings: 2 },
      { id: 'salad', servings: 2 },
    ]);
    expect(added).toBe(1);
    expect(out.entries).toEqual([
      { rid: 'chili', servings: 6, skip: ['i1'] },
      { rid: 'salad', servings: 2, skip: [] },
    ]);
    expect(out.manual).toEqual([{ id: 'm', text: 'coffee' }]);
    expect(out.checked).toEqual({ 'm:m': true });
    expect(out.shareBook).toBe('b1');
  });

  it('starts an empty list when there is none', () => {
    expect(parseGrocery(null)).toEqual({ entries: [], manual: [], checked: {} });
  });
});
