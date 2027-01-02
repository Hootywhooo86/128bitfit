import { parseWorn, type Worn } from '@/lib/game/gear';
import { applyGear } from '@/lib/gear';
import { widgetsChanged } from '@/lib/widget-refresh';
import { getSetting, setSetting } from './settings-queries';

/** A settings key, so it exports and restores with everything else. */
const KEY = 'guy_gear';
/** The way the widget's man is facing, 0 to 15. */
const TURN_KEY = 'widget_guy_turn';

export async function loadGear(): Promise<void> {
  applyGear(parseWorn(await getSetting(KEY)));
}

export async function saveGear(worn: Worn): Promise<void> {
  await setSetting(KEY, JSON.stringify(worn));
  applyGear(worn);
  widgetsChanged();
}

export async function guyTurn(): Promise<number> {
  const n = Number(await getSetting(TURN_KEY));
  return Number.isInteger(n) && n >= 0 && n < 16 ? n : 0;
}

/** A quarter of a half turn at a time: eight taps bring him round. */
export async function turnGuy(): Promise<void> {
  await setSetting(TURN_KEY, String(((await guyTurn()) + 2) % 16));
}
