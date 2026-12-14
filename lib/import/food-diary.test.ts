import { describe, expect, it } from 'vitest';
import { looksLikeFoodDiary, mealOf, parseFoodDiary } from './food-diary';

const CRONOMETER = `Day,Time,Group,Food Name,Amount,Energy (kcal),Alcohol (g),Caffeine (mg),Water (g),Carbs (g),Fiber (g),Fat (g),Protein (g)
2026-12-01,7:42 AM,Breakfast,"Egg, Whole, Raw",2.00 large,143.00,0.00,0.00,76.15,0.72,0.00,9.51,12.56
2026-12-01,12:30 PM,Lunch,Chicken Breast,150 g,247.50,,,,0.00,0.00,5.40,46.50
2026-12-01,,Uncategorized,Mystery,1 serving,,,,,,,,
`;

const MFP = `Date,Meal,Calories,Fat (g),Saturated Fat,Polyunsaturated Fat,Monounsaturated Fat,Trans Fat,Cholesterol,Sodium (mg),Potassium,Carbohydrates (g),Fiber,Sugar,Protein (g),Note
2026-12-01,Breakfast,410.0,18.2,6.1,1.0,2.0,0.0,370.0,520.0,300.0,32.5,3.0,8.0,28.4,
2026-12-01,Snacks,"1,250.0",,,,,,,,,140.0,,,,
`;

describe('food diary import', () => {
  it('reads Cronometer foods with their meal, time and macros', () => {
    const r = parseFoodDiary(CRONOMETER);
    if ('error' in r) throw new Error(r.error);
    expect(r.format).toBe('cronometer');
    expect(r.logs).toHaveLength(2);
    expect(r.logs[0]).toEqual({
      date: '2026-12-01',
      time: '07:42',
      meal: 'breakfast',
      name: 'Egg, Whole, Raw',
      amount: '2.00 large',
      calories: 143,
      protein: 12.56,
      fat: 9.51,
      carb: 0.72,
    });
    expect(r.logs[1].time).toBe('12:30');
    expect(r.skipped).toEqual([{ row: 4, reason: 'no calories' }]);
  });

  it('reads MyFitnessPal meal totals, keeping missing macros unknown', () => {
    const r = parseFoodDiary(MFP);
    if ('error' in r) throw new Error(r.error);
    expect(r.format).toBe('myfitnesspal');
    expect(r.logs[0]).toMatchObject({ name: 'MyFitnessPal breakfast', meal: 'breakfast', calories: 410, protein: 28.4, fat: 18.2, carb: 32.5 });
    expect(r.logs[1]).toMatchObject({ meal: 'snack', calories: 1250, protein: null, fat: null, carb: 140 });
  });

  it('recognises the files and refuses others plainly', () => {
    expect(looksLikeFoodDiary(CRONOMETER)).toBe(true);
    expect(looksLikeFoodDiary(MFP)).toBe(true);
    expect(looksLikeFoodDiary('Date,Exercise Name,Reps\n')).toBe(false);
    expect('error' in parseFoodDiary('a,b\n1,2\n')).toBe(true);
  });

  it('maps meal names', () => {
    expect(['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Supper', 'Uncategorized'].map(mealOf)).toEqual([
      'breakfast', 'lunch', 'dinner', 'snack', 'dinner', 'snack',
    ]);
  });
});
