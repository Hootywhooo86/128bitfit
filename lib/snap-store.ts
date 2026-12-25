/** The files behind "snap now, sort later". The list is in db/quick-log-queries.ts. */
import { Directory, File, Paths } from 'expo-file-system';
import { addSnap, removeSnap } from '@/db/quick-log-queries';
import type { MealType } from '@/db/schema';
import { SNAP_DIR, type Snap } from './snaps';

/** Copies the shot out of the camera's cache, which Android clears, then lists it. */
export async function keepSnap(sourceUri: string, meal: MealType, takenAt: Date): Promise<Snap> {
  const dir = new Directory(Paths.document, SNAP_DIR);
  if (!dir.exists) dir.create({ intermediates: true });
  const target = new File(dir, `${Date.now()}.jpg`);
  await new File(sourceUri).copy(target);
  return addSnap({ photoUri: target.uri, meal, takenAt: takenAt.getTime() });
}

/** The photo as base64, or null when the file is not on this phone. */
export async function readSnap(snap: Snap): Promise<string | null> {
  const file = new File(snap.photoUri);
  return file.exists ? file.base64() : null;
}

export async function dropSnap(snap: Snap): Promise<void> {
  await removeSnap(snap.id);
  try {
    const file = new File(snap.photoUri);
    if (file.exists) file.delete();
  } catch {
    // Off the list, which is what was asked for.
  }
}
