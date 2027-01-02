/**
 * What the dungeon has to say, in our own words. Crawler style only.
 *
 * The jokes are on the dungeon, never on the user. Nothing here praises
 * eating less, losing weight or training through pain, and nothing claims a
 * number (lib/crawler-lines.test.ts).
 */
export type Tab = 'home' | 'train' | 'fuel' | 'coach';

export const LINES: Record<Tab, readonly string[]> = {
  home: [
    'You woke up. The dungeon is annoyed.',
    'The door is open. It is always open.',
    'Somewhere below, something heavy waits.',
    'Today’s forecast: dark, with stairs.',
  ],
  train: [
    'Heavy things ahead. Pick them up. Put them back.',
    'The iron did not ask for your opinion.',
    'This room is full of monsters. They have handles.',
    'Rest is allowed. Even goblins take breaks.',
  ],
  fuel: [
    'Eat something. Nobody swings an axe on air.',
    'The kitchen is a safe room. Mostly.',
    'Cooked is good. Identified is better.',
    'Feed the crawler. The crawler does the work.',
  ],
  coach: [
    'Advice from someone who has read the map.',
    'Ask away. The walls are listening anyway.',
    'No prophecies. Just your own numbers.',
    'Wisdom, minus the riddles.',
  ],
};

export const FLOOR_LINES = [
  'The floor is quiet. That was you.',
  'The monsters have asked for a day off.',
  'Loot your water bottle. You earned it.',
  'Written down, carved in stone, done.',
] as const;

/** The same line all day, a new one tomorrow. */
export function lineFor(list: readonly string[], now = new Date()): string {
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  return list[day % list.length];
}
