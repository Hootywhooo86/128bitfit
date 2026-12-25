import type { Look } from './cosmetics';
import type { TrophyId } from './trophies';

/**
 * Hand-authored pixel sprites. One character per pixel, '.' is empty.
 *
 * Colours are tokens, not values, so the screen decides what they are: the
 * game uses greys and the accent colour only — never the muscle-load heat
 * colours, which mean data.
 */
export type Tone =
  | 'outline'
  | 'hair'
  | 'hairLight'
  | 'skin'
  | 'skinDark'
  | 'light'
  | 'lightDark'
  | 'mid'
  | 'dark'
  | 'white'
  | 'accent'
  | 'accentDim';

/**
 * The left half of the hero, 16 of 32 columns, 48 rows; the right half mirrors
 * it. 'o' is the top, 'p' the shorts, 'B' the waistband: outfits decide their
 * tone. A capital is the same material in shade.
 */
const HERO_HALF = [
  '...........hhhhh',
  '.........hhHHHHH',
  '........hhHHHHHH',
  '........hhhhhhhh',
  '........hhhhhhhh',
  '........hhssssss',
  '........hsssssss',
  '........hsSkkkss',
  '.......sssswksss',
  '.......sssswkssS',
  '.......SsssssSSS',
  '........Ssssssss',
  '.........ssskkkk',
  '.........Sssssss',
  '..........Ssssss',
  '............SSSS',
  '............ssss',
  '........oooossss',
  '.....ooooooooSss',
  '...ooooooooooooo',
  '..oooooooooooooo',
  '..oooooooooooooo',
  '..oooOoooooooooo',
  '..oooOoooooooooo',
  '..oooOOoooooooOO',
  '..sss.OooOOOOOOo',
  '.ssss.oooooooooO',
  '.sssS.oooooooooO',
  '.sss..ooooooOOoO',
  '.sss...ooooooooO',
  '.sss...ooooooooO',
  '.sSs...BBBBBBBBB',
  '.ss...pppppppppp',
  '.sss..pppppppppP',
  '..ss..pppppppppP',
  '......ppppppppPP',
  '......pppppppP..',
  '......pppppppP..',
  '......PPPPPPPP..',
  '.......ssssssS..',
  '.......sssssS...',
  '.......SsssSS...',
  '.......sssssS...',
  '........ssssS...',
  '........wwwww...',
  '........kkkkk...',
  '......kkkkkkk...',
  '......kkkkkkk...',
];

export const HERO_WIDTH = 32;
export const HERO_HEIGHT = HERO_HALF.length;
/** Rows the running frames treat as bare arm and as leg. */
const ARM_ROWS = [25, 34];
const LEG_ROW = 39;
/** Columns further out than this, on either side, are arm. */
const ARM_COLS = 5;

type Paint = (x: number, y: number, shade: boolean) => Tone;

const plain = (lit: Tone, shaded: Tone): Paint => (_x, _y, shade) => (shade ? shaded : lit);
/** Columns from the centre line: 0 for the middle two, 15 at the edges. */
const out = (x: number) => (x < HERO_WIDTH / 2 ? HERO_WIDTH / 2 - 1 - x : x - HERO_WIDTH / 2);

const OUTFITS: Record<string, { top: Paint; belt: Paint; bottom: Paint }> = {
  tee: { top: plain('light', 'lightDark'), belt: plain('outline', 'outline'), bottom: plain('dark', 'outline') },
  tank: {
    // Bare shoulders and arms: only the straps and the body are cloth.
    top: (x, y, shade) =>
      out(x) >= 9 || (y <= 19 && out(x) >= 7) ? (shade ? 'skinDark' : 'skin') : shade ? 'lightDark' : 'light',
    belt: plain('outline', 'outline'),
    bottom: plain('dark', 'outline'),
  },
  gi: {
    // A white gi: a dark lapel crossing the chest, and a belt in the accent.
    top: (x, y, shade) => {
      const lapel = y >= 18 && Math.abs(x - (10 + (y - 18) * 0.9)) < 1.2;
      const collar = y >= 17 && y <= 24 && Math.abs(x - (21 - (y - 18) * 0.9)) < 1.2;
      return lapel || collar ? 'mid' : shade ? 'lightDark' : 'white';
    },
    belt: plain('accent', 'accentDim'),
    bottom: plain('white', 'lightDark'),
  },
  armor: {
    // Accent pauldrons over a banded breastplate.
    top: (x, y, shade) => {
      if (out(x) >= 9) return y % 4 === 3 || shade ? 'accentDim' : 'accent';
      if (y >= 25 && y % 3 === 1) return 'dark';
      return shade ? 'mid' : out(x) === 0 ? 'white' : 'lightDark';
    },
    belt: plain('accent', 'accentDim'),
    bottom: (_x, y, shade) => (shade || y === 36 ? 'dark' : 'mid'),
  },
};

const TONE_OF: Record<string, [Tone, Tone]> = {
  h: ['hair', 'hair'],
  H: ['hairLight', 'hair'],
  s: ['skin', 'skinDark'],
  S: ['skinDark', 'skinDark'],
  k: ['outline', 'outline'],
  w: ['white', 'lightDark'],
};

/** The hero in a given look, as rows of tones (null = empty). */
export function heroPixels(look: Look): (Tone | null)[][] {
  const outfit = OUTFITS[look.outfit] ?? OUTFITS.tee;
  const rows = HERO_HALF.map((r) => r + [...r].reverse().join(''));
  const grid = rows.map((row, y) =>
    [...row].map((c, x): Tone | null => {
      if (c === '.') return null;
      // Lit from the left, so every right-hand edge is in shade.
      const edge = (row[x + 1] ?? '.') === '.';
      if (c === 'o' || c === 'O') return outfit.top(x, y, edge || c === 'O');
      if (c === 'p' || c === 'P') return outfit.bottom(x, y, edge || c === 'P');
      if (c === 'B') return outfit.belt(x, y, edge);
      return TONE_OF[c]?.[edge ? 1 : 0] ?? null;
    })
  );
  const set = (x: number, y: number, t: Tone) => {
    if (grid[y] && x >= 0 && x < HERO_WIDTH) grid[y][x] = t;
  };
  if (look.headband === 'sweatband' || look.headband === 'bandana') {
    for (let x = 8; x <= 23; x++) {
      set(x, 3, 'accent');
      set(x, 4, x >= 21 ? 'accentDim' : 'accent');
      set(x, 5, 'accentDim');
    }
  }
  if (look.headband === 'bandana') {
    // The knot and its two tails, off to the right.
    for (const [x, y] of [[24, 4], [25, 4], [24, 5], [25, 5], [26, 6], [27, 7], [27, 8]]) set(x, y, 'accent');
    for (const [x, y] of [[25, 6], [25, 7], [26, 7], [26, 8], [28, 9]]) set(x, y, 'accentDim');
  }
  if (look.headband === 'crown') {
    for (const x of [8, 9, 14, 15, 16, 17, 22, 23]) set(x, 0, 'accent');
    for (let x = 8; x <= 23; x++) {
      set(x, 1, out(x) % 7 <= 2 ? 'accent' : 'accentDim');
      set(x, 2, 'accent');
      set(x, 3, 'accentDim');
    }
    for (const x of [15, 16]) set(x, 2, 'white');
  }
  return grid;
}

/** Pets: 8 by 8, drawn at twice that by `petPixels`, at the hero's feet. 'a' accent, 'l' light, 'k' outline. */
export const PETS: Record<string, string[]> = {
  slime: [
    '........',
    '...kk...',
    '..kaak..',
    '.kaaaak.',
    'kakaakak',
    'kaaaaaak',
    'kaaaaaak',
    '.kkkkkk.',
  ],
  cat: [
    'l..l....',
    'llll....',
    'lklk...l',
    'llll...l',
    '.lllll.l',
    '.llllll.',
    '.llllll.',
    '.l..l...',
  ],
  dragon: [
    '.....kk.',
    '....kaak',
    '....kaka',
    'k..kaaak',
    'kakaaak.',
    '.kaaaak.',
    '..kaak..',
    '..k..k..',
  ],
};

const PET_TONE: Record<string, Tone> = { a: 'accent', l: 'light', k: 'outline' };

/**
 * A pet at 16 by 16, so its pixels are the hero's size. Each pixel becomes
 * four, and a corner takes its neighbours' colour where they agree, which
 * rounds the steps (the Scale2x rule) without a second set of drawings.
 */
export function petPixels(id: string): (Tone | null)[][] | null {
  const rows = PETS[id];
  if (!rows) return null;
  const at = (x: number, y: number) => rows[y]?.[x] ?? '.';
  const big: string[][] = Array.from({ length: rows.length * 2 }, () => []);
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      const [up, down, left, right] = [at(x, y - 1), at(x, y + 1), at(x - 1, y), at(x + 1, y)];
      const flat = up === down || left === right;
      big[y * 2].push(!flat && left === up ? left : c, !flat && up === right ? right : c);
      big[y * 2 + 1].push(!flat && left === down ? left : c, !flat && down === right ? right : c);
    })
  );
  return big.map((row) => row.map((c) => (c === '.' ? null : (PET_TONE[c] ?? null))));
}

/**
 * Trophy icons, 16 by 16. '#' body, '+' shade, '*' shine. Earned ones are
 * drawn in the accent colour, locked ones in grey.
 */
export const TROPHY_SPRITES: Record<TrophyId, string[]> = {
  'first-blood': [
    '..............##',
    '.............#*#',
    '............#*#.',
    '...........#*#..',
    '..........#*#...',
    '.........#*#....',
    '........#*#.....',
    '.......#*#......',
    '..#...#*#.......',
    '..##.#*#........',
    '...###+.........',
    '....#+#.........',
    '...#+###........',
    '..#+#..##.......',
    '.#+#............',
    '.##.............',
  ],
  'iron-plate': [
    '................',
    '.....######.....',
    '...##++++++##...',
    '..#++######++#..',
    '..#+##....##+#..',
    '.#+##......##+#.',
    '.#+#...##...#+#.',
    '.#+#..#..#..#+#.',
    '.#+#..#..#..#+#.',
    '.#+#...##...#+#.',
    '.#+##......##+#.',
    '..#+##....##+#..',
    '..#++######++#..',
    '...##++++++##...',
    '.....######.....',
    '................',
  ],
  'ton-up': [
    '................',
    '................',
    '................',
    '..##........##..',
    '.###........###.',
    '.###+......+###.',
    '####+......+####',
    '####++++++++####',
    '####++++++++####',
    '####+......+####',
    '.###+......+###.',
    '.###........###.',
    '..##........##..',
    '................',
    '................',
    '................',
  ],
  'dungeon-crawler': [
    '................',
    '......####......',
    '....##++++##....',
    '...#++++++++#...',
    '..#++#++++#++#..',
    '..#++#++++#++#..',
    '..#++#++++#++#..',
    '..#++++++++++#..',
    '..#++#++++#++#..',
    '..#++#+++*#++#..',
    '..#++#++++#++#..',
    '..#++#++++#++#..',
    '..#++++++++++#..',
    '..############..',
    '.##############.',
    '................',
  ],
  'boss-rush': [
    '................',
    '.....######.....',
    '...##++++++##...',
    '..#++++++++++#..',
    '..#++++++++++#..',
    '.#++..++++..++#.',
    '.#+....++....+#.',
    '.#+....++....+#.',
    '.#++..+..+..++#.',
    '..#+++....+++#..',
    '...#++++++++#...',
    '....#+#++#+#....',
    '....#+#++#+#....',
    '.....######.....',
    '................',
    '................',
  ],
  'world-map': [
    '................',
    '.....######.....',
    '...##+##++++##..',
    '..#+####+++++#..',
    '.#++###+++##++#.',
    '.#+++#++++###+#.',
    '#+++++++++####+#',
    '#++##+++++###++#',
    '#+####+++++#+++#',
    '#++####+++++++##',
    '.#++###++++++#+.',
    '.#+++#+++++##+#.',
    '..#++++++####+..',
    '...##++++++##...',
    '.....######.....',
    '................',
  ],
  marathon: [
    '................',
    '.##############.',
    '.#+#********#+#.',
    '.#+#********#+#.',
    '.#+#****##**#+#.',
    '.#+#****##**#+#.',
    '.#+##########+#.',
    '.#++++++++++++#.',
    '.#+##########+#.',
    '.#+#........#+#.',
    '.#+#.######.#+#.',
    '.#+#........#+#.',
    '.#+#.####...#+#.',
    '.#+#........#+#.',
    '.##############.',
    '................',
  ],
  'potion-master': [
    '................',
    '......####......',
    '......#++#......',
    '.......##.......',
    '......#..#......',
    '......#..#......',
    '.....#....#.....',
    '....#......#....',
    '...#++++++++#...',
    '..#+*++++++++#..',
    '..#+*++++++++#..',
    '..#++++++++++#..',
    '..#++++++++++#..',
    '...#++++++++#...',
    '....########....',
    '................',
  ],
  'new-game-plus': [
    '................',
    '...###....###...',
    '..#+++#..#+++#..',
    '.#+++++##+++++#.',
    '.#++++++++++++#.',
    '.#+++++**+++++#.',
    '.#+++++**+++++#.',
    '.#+++******+++#.',
    '..#++******++#..',
    '...#+++**+++#...',
    '....#++**++#....',
    '.....#++++#.....',
    '......#++#......',
    '.......##.......',
    '................',
    '................',
  ],
};

export function trophyPixels(id: TrophyId, earned: boolean): (Tone | null)[][] {
  const map: Record<string, Tone> = earned
    ? { '#': 'accent', '+': 'accentDim', '*': 'white' }
    : { '#': 'dark', '+': 'outline', '*': 'mid' };
  return TROPHY_SPRITES[id].map((row) => [...row].map((c) => (c === '.' ? null : (map[c] ?? null))));
}

/**
 * The hero mid-stride, for the pull-to-refresh run: frame `k` of four. The
 * legs scissor below the shorts, the arms swing against them, and the body
 * dips on the passing frames. Built from the standing hero, so it wears the
 * same look.
 */
export function heroRunFrame(look: Look, k: number): (Tone | null)[][] {
  const stand = heroPixels(look);
  const STRIDE: [number, number, number][] = [
    [-2, 2, 0],
    [0, 0, 1],
    [2, -2, 0],
    [0, 0, 1],
  ];
  const [left, right, dip] = STRIDE[((k % 4) + 4) % 4];
  const next: (Tone | null)[][] = stand.map((row) => row.map(() => null));
  const put = (x: number, y: number, t: Tone | null) => {
    if (t && next[y] && x >= 0 && x < HERO_WIDTH) next[y][x] = t;
  };
  stand.forEach((row, y) =>
    row.forEach((t, x) => {
      if (!t) return;
      // Legs and feet move apart; everything above them only dips.
      if (y >= LEG_ROW) put(x + (x < HERO_WIDTH / 2 ? left : right), y, t);
      // Arms (the outer columns) swing, each against the leg on its side.
      else if ((x < ARM_COLS || x >= HERO_WIDTH - ARM_COLS) && y >= ARM_ROWS[0] && y <= ARM_ROWS[1])
        put(x, y + (x < ARM_COLS ? left : right), t);
      else put(x, y + dip, t);
    })
  );
  return next;
}
