import { asc, eq } from 'drizzle-orm';
import type { Site, TapeUnit } from '@/lib/measurements';
import { db } from './client';
import { newId } from './id';
import { bodyMeasurements, type BodyMeasurement } from './schema';

export async function listMeasurements(): Promise<BodyMeasurement[]> {
  return db.select().from(bodyMeasurements).orderBy(asc(bodyMeasurements.measuredAt));
}

/**
 * Saves only the sites that were filled in. Blank sites are skipped, never
 * stored as zero. Returns how many were saved.
 */
export async function addMeasurements(
  values: Partial<Record<Site, number>>,
  unit: TapeUnit,
  measuredAt: Date = new Date(),
  note: string | null = null
): Promise<number> {
  const rows = Object.entries(values)
    .filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .map(([site, v]) => ({
      id: newId('bm'),
      site: site as Site,
      value: v as number,
      unit,
      measuredAt,
      note,
    }));
  if (rows.length) await db.insert(bodyMeasurements).values(rows);
  return rows.length;
}

export async function deleteMeasurement(id: string): Promise<void> {
  await db.delete(bodyMeasurements).where(eq(bodyMeasurements.id, id));
}
