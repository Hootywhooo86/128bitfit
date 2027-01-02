import { applyLook, DEFAULT_LOOK, isLook, type AppLook } from '@/lib/look';
import { widgetsChanged } from '@/lib/widget-refresh';
import { getSetting, setSetting } from './settings-queries';

/** A settings key, so it exports and restores with everything else. */
const KEY = 'app_look';

/** Reads the saved style and applies it. Run once, before the first screen draws. */
export async function loadLook(): Promise<void> {
  const raw = await getSetting(KEY);
  applyLook(isLook(raw) ? raw : DEFAULT_LOOK);
}

export async function saveLook(look: AppLook): Promise<void> {
  await setSetting(KEY, look);
  applyLook(look);
  widgetsChanged();
}
