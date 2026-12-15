import { describe, expect, it } from 'vitest';
import {
  checkIns,
  convertTape,
  measurementSummary,
  siteTrends,
  tapeUnitFor,
  thenVsNow,
  trendLine,
  type MeasurementRow,
} from './measurements';

const at = (iso: string) => new Date(iso);
const row = (id: string, site: MeasurementRow['site'], value: number, iso: string, unit: 'in' | 'cm' = 'in'): MeasurementRow => ({
  id,
  site,
  value,
  unit,
  measuredAt: at(iso),
});

describe('tape units', () => {
  it('converts inches and centimetres both ways', () => {
    expect(convertTape(10, 'in', 'cm')).toBeCloseTo(25.4);
    expect(convertTape(25.4, 'cm', 'in')).toBeCloseTo(10);
    expect(convertTape(30, 'in', 'in')).toBe(30);
  });
  it('follows the weight unit', () => {
    expect(tapeUnitFor('kg')).toBe('cm');
    expect(tapeUnitFor('lb')).toBe('in');
  });
});

describe('siteTrends', () => {
  it('shows nothing for an unmeasured site, never zero', () => {
    const t = siteTrends([], 'in');
    expect(t.every((x) => x.status === 'none')).toBe(true);
    expect(trendLine(t[0], 'in')).toBe('Not measured yet');
  });

  it('needs two entries before it calls anything a trend', () => {
    const t = siteTrends([row('a', 'waist', 34, '2026-11-01T08:00:00')], 'in');
    const waist = t.find((x) => x.site === 'waist')!;
    expect(waist.status).toBe('one');
    expect(trendLine(waist, 'in')).toBe('One more entry for a trend');
  });

  it('measures change oldest to newest, across units', () => {
    const t = siteTrends(
      [row('b', 'waist', 33, '2026-12-01T08:00:00'), row('a', 'waist', 86.36, '2026-11-01T08:00:00', 'cm')],
      'in'
    );
    const waist = t.find((x) => x.site === 'waist')!;
    expect(waist.status).toBe('trend');
    if (waist.status !== 'trend') return;
    expect(waist.first).toBe(34);
    expect(waist.latest).toBe(33);
    expect(waist.change).toBe(-1);
    expect(trendLine(waist, 'in')).toMatch(/^−1 in since /);
  });
});

describe('then vs now', () => {
  const photos = [
    { id: 'p1', uri: 'file:///1-side.jpg', pose: 'side', takenAt: at('2026-10-01T07:00:00') },
    { id: 'p2', uri: 'file:///1-front.jpg', pose: 'front', takenAt: at('2026-10-01T07:01:00') },
    { id: 'p3', uri: 'file:///2.jpg', pose: 'front', takenAt: at('2026-11-15T07:00:00') },
    { id: 'p4', uri: 'file:///3.jpg', pose: 'front', takenAt: at('2026-12-01T07:00:00') },
  ];
  const rows = [
    row('a', 'waist', 35, '2026-10-01T07:10:00'),
    row('b', 'arms', 14, '2026-10-01T07:12:00'),
    row('c', 'waist', 33.5, '2026-12-01T07:10:00'),
  ];

  it('pairs a photo with measurements from the same day, front pose first', () => {
    const list = checkIns(photos, rows, 'in');
    expect(list.map((c) => c.day)).toEqual(['2026-10-01', '2026-12-01']);
    expect(list[0].photo.id).toBe('p2');
    expect(list[0].measures).toEqual({ waist: 35, arms: 14 });
  });

  it('needs two check-ins, and skips photo days with no tape', () => {
    const pair = thenVsNow(checkIns(photos, rows, 'in'));
    expect(pair?.then.day).toBe('2026-10-01');
    expect(pair?.now.day).toBe('2026-12-01');
    expect(thenVsNow(checkIns(photos, rows.slice(0, 1), 'in'))).toBeNull();
  });
});

describe('coach summary', () => {
  it('is empty with no measurements and says when there is no trend yet', () => {
    expect(measurementSummary([], 'in')).toEqual([]);
    const lines = measurementSummary(
      [row('a', 'waist', 35, '2026-10-01T08:00:00'), row('b', 'waist', 34, '2026-10-31T08:00:00'), row('c', 'neck', 15, '2026-10-31T08:00:00')],
      'in'
    );
    expect(lines).toEqual(['Waist: 34 in, -1 over 30 days', 'Neck: 15 in (one entry, no trend yet)']);
  });
});
