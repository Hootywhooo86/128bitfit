/**
 * Tape measurements: pure helpers for trends, units and "then vs now" photo
 * pairing. No React Native, no database, so it is tested directly.
 *
 * A trend needs two entries for that site. One entry is a starting point, not
 * a change, and is never shown as "0".
 */

export const SITES = ['waist', 'chest', 'arms', 'thighs', 'hips', 'neck'] as const;
export type Site = (typeof SITES)[number];
export type TapeUnit = 'cm' | 'in';

export const SITE_LABEL: Record<Site, string> = {
  waist: 'Waist',
  chest: 'Chest',
  arms: 'Arms',
  thighs: 'Thighs',
  hips: 'Hips',
  neck: 'Neck',
};

export type MeasurementRow = {
  id: string;
  site: Site;
  value: number;
  unit: TapeUnit;
  measuredAt: Date;
  note?: string | null;
};

export function convertTape(value: number, from: TapeUnit, to: TapeUnit): number {
  if (from === to) return value;
  return from === 'in' ? value * 2.54 : value / 2.54;
}

export function roundTape(n: number): number {
  return Math.round(n * 10) / 10;
}

/** The unit tape figures show in: inches for lb users, cm for kg users. */
export function tapeUnitFor(weightUnit: 'kg' | 'lb'): TapeUnit {
  return weightUnit === 'kg' ? 'cm' : 'in';
}

export type SiteTrend =
  | { site: Site; status: 'none' }
  | { site: Site; status: 'one'; latest: number; at: Date }
  | {
      site: Site;
      status: 'trend';
      latest: number;
      at: Date;
      first: number;
      firstAt: Date;
      change: number;
      /** Oldest first, in the display unit, for the line. */
      points: { at: Date; value: number }[];
    };

/** Per-site state, in `unit`, from rows in any order and any unit. */
export function siteTrends(rows: readonly MeasurementRow[], unit: TapeUnit): SiteTrend[] {
  return SITES.map((site) => {
    const mine = rows
      .filter((r) => r.site === site)
      .sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime())
      .map((r) => ({ at: r.measuredAt, value: roundTape(convertTape(r.value, r.unit, unit)) }));
    if (mine.length === 0) return { site, status: 'none' as const };
    const last = mine[mine.length - 1];
    if (mine.length === 1) return { site, status: 'one' as const, latest: last.value, at: last.at };
    const first = mine[0];
    return {
      site,
      status: 'trend' as const,
      latest: last.value,
      at: last.at,
      first: first.value,
      firstAt: first.at,
      change: roundTape(last.value - first.value),
      points: mine,
    };
  });
}

/** "−1.2 in since Mar 3", or what is still needed. */
export function trendLine(t: SiteTrend, unit: TapeUnit): string {
  if (t.status === 'none') return 'Not measured yet';
  if (t.status === 'one') return 'One more entry for a trend';
  const since = t.firstAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (t.change === 0) return `No change since ${since}`;
  const sign = t.change > 0 ? '+' : '−';
  return `${sign}${Math.abs(t.change)} ${unit} since ${since}`;
}

/** Local calendar day, "2026-12-15". */
export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export type PhotoLike = { id: string; uri: string; pose: string; takenAt: Date };

export type CheckIn = {
  day: string;
  photo: PhotoLike;
  /** Measurements taken that same day, by site, in the display unit. */
  measures: Partial<Record<Site, number>>;
};

/**
 * Days with both a photo and at least one measurement. Front pose is
 * preferred so "then" and "now" compare like with like.
 */
export function checkIns(
  photos: readonly PhotoLike[],
  rows: readonly MeasurementRow[],
  unit: TapeUnit
): CheckIn[] {
  const byDay = new Map<string, Partial<Record<Site, number>>>();
  const sorted = [...rows].sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime());
  for (const r of sorted) {
    const k = dayKey(r.measuredAt);
    const m = byDay.get(k) ?? {};
    m[r.site] = roundTape(convertTape(r.value, r.unit, unit));
    byDay.set(k, m);
  }
  const photoByDay = new Map<string, PhotoLike>();
  for (const p of photos) {
    const k = dayKey(p.takenAt);
    const have = photoByDay.get(k);
    if (!have || (p.pose === 'front' && have.pose !== 'front')) photoByDay.set(k, p);
  }
  return [...photoByDay.entries()]
    .filter(([k]) => byDay.has(k))
    .map(([day, photo]) => ({ day, photo, measures: byDay.get(day)! }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** The first and latest check-in, or null until there are two. */
export function thenVsNow(list: readonly CheckIn[]): { then: CheckIn; now: CheckIn } | null {
  if (list.length < 2) return null;
  return { then: list[0], now: list[list.length - 1] };
}

/**
 * One line per measured site for the coach, newest value and the change when
 * there is one. Empty when nothing has been measured.
 */
export function measurementSummary(rows: readonly MeasurementRow[], unit: TapeUnit): string[] {
  return siteTrends(rows, unit).flatMap((t) => {
    if (t.status === 'none') return [];
    if (t.status === 'one') return [`${SITE_LABEL[t.site]}: ${t.latest} ${unit} (one entry, no trend yet)`];
    const days = Math.round((t.at.getTime() - t.firstAt.getTime()) / 86_400_000);
    const sign = t.change > 0 ? '+' : t.change < 0 ? '-' : '±';
    return [`${SITE_LABEL[t.site]}: ${t.latest} ${unit}, ${sign}${Math.abs(t.change)} over ${days} days`];
  });
}
