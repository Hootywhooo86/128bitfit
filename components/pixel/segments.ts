/**
 * How many blocks of a segmented pixel bar to light for a percentage.
 *
 * Rounded to the nearest block, with two exceptions that keep the bar honest:
 * anything above zero lights at least one block, so a small real amount never
 * looks like nothing; and anything short of 100 leaves at least one block dark,
 * so "nearly there" never looks like "done". Zero, and a missing value passed
 * in as zero, light nothing.
 */
export function litSegments(pct: number, count: number): number {
  if (!Number.isFinite(pct) || count <= 0 || pct <= 0) return 0;
  if (pct >= 100) return count;
  const n = Math.round((pct / 100) * count);
  return Math.max(1, Math.min(count - 1, n));
}
