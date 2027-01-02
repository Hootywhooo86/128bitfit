/**
 * Design tokens, ported verbatim from prototype/app-shell.html.
 *
 * CLAUDE.md makes that prototype the visual spec, so these are its `:root`
 * variables rather than an approximation of them. If a value here and a value
 * there disagree, the prototype is right.
 *
 * Monochrome. Colour only ever means data — see `muscleHeat` and `muscleRole`.
 * The one exception is the accent, which the user picks (lib/accent.ts) and
 * which is read live through the getters below.
 */
import { currentAccent, currentOnAccent, paintVersion } from './accent';
import { isCrawler } from './look';

/** The greys of each style. Crawler's lean cool, like stone; none is a data colour. */
const CHROME = {
  classic: {
    bg: '#000000', surface: '#0d0d0d', surfaceAlt: '#171717', track: '#212121', border: '#242424', borderBright: '#3a3a3a',
    text: '#ffffff', textMuted: '#8c8c8c', textDim: '#575757', chip: '#171717', bar: '#080808',
  },
  crawler: {
    bg: '#07080a', surface: '#15171c', surfaceAlt: '#1d2026', track: '#2a2e36', border: '#3b404a', borderBright: '#626976',
    text: '#f4f4f6', textMuted: '#a4a9b4', textDim: '#7c828e', chip: '#22252c', bar: '#101216',
  },
} as const;
const chrome = () => (isCrawler() ? CHROME.crawler : CHROME.classic);

export const colors = {
  get bg(): string {
    return chrome().bg;
  },
  /** --card */
  get surface(): string {
    return chrome().surface;
  },
  /** --card2 */
  get surfaceAlt(): string {
    return chrome().surfaceAlt;
  },
  /** --card3, the track behind a bar */
  get track(): string {
    return chrome().track;
  },
  /** --line */
  get border(): string {
    return chrome().border;
  },
  /** --line2, the border of something focused or pressed */
  get borderBright(): string {
    return chrome().borderBright;
  },
  /** --fg */
  get text(): string {
    return chrome().text;
  },
  /** --muted */
  get textMuted(): string {
    return chrome().textMuted;
  },
  /** --dim: labels, captions, anything secondary to muted */
  get textDim(): string {
    return chrome().textDim;
  },
  /** User-selectable. Buttons, highlights, active tabs, progress fills, links — never data. */
  get accent(): string {
    return currentAccent();
  },
  /** Text drawn on the accent: black or white, whichever reads. */
  get onAccent(): string {
    return currentOnAccent();
  },
  get chip(): string {
    return chrome().chip;
  },
  get chipActive(): string {
    return currentAccent();
  },
  get chipActiveText(): string {
    return currentOnAccent();
  },
  /** The tab bar's face. */
  get bar(): string {
    return chrome().bar;
  },
  /** Over target. The prototype's --warn. */
  danger: '#ff4d6d',
};

export const fonts = {
  /** Section labels and headers only. Never body text. */
  pixel: 'Silkscreen_400Regular',
  pixelBold: 'Silkscreen_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};

/**
 * Muscle load: yellow (1-3 sets) -> orange (4-7) -> red (8+). The prototype's
 * --h1c / --h2c / --h3c. Untrained stays grey — absence of load, not a low
 * amount of it. A user-selectable accent must never be added to this scale.
 */
export const muscleHeat = {
  none: '#2a2a2a',
  light: '#ffd95e',
  medium: '#ff9a3d',
  heavy: '#ff4d6d',
} as const;

/**
 * How the muscle map colours a session: red where the muscle was the target of
 * an exercise, yellow where it only assisted. Same two ends as the load scale,
 * so the two never read as different meanings of the same colour.
 */
export const muscleRole = {
  primary: '#ff4d6d',
  secondary: '#ffd95e',
  none: 'transparent',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
};

/**
 * Corner radii. Pixel art has no curves, so these are square: a rounded
 * corner at 3x density is a smear of anti-aliased greys, which is exactly the
 * look the 128-bit style is not. The shared components (components/ui.tsx)
 * draw stepped corners with PixelFrame instead; a screen's own chips and
 * boxes, which read these, get hard square corners.
 *
 * Kept as an object, and kept the same keys, so every call site still
 * compiles.
 */
export const radius = {
  sm: 0,
  md: 0,
  lg: 0,
  pill: 0,
};

/**
 * The pixel-art grid. One "art pixel" is `unit` dp; borders, corner steps and
 * press offsets are whole multiples of it so nothing lands between pixels.
 *
 * Every colour here is a grey: the frame is chrome, and chrome never carries
 * meaning. The accent is applied by the component that wants it.
 */
export const pixel = {
  unit: 2,
  /** Frame border thickness. */
  get border(): number {
    return isCrawler() ? 3 : 2;
  },
  /** How far each corner is cut in — one art pixel, the classic stepped box. */
  get step(): number {
    return isCrawler() ? 3 : 2;
  },
  /** How far a pressed control drops. Replaces the opacity fade. */
  press: 2,
  /** The 1dp bevel just inside a frame: lit along the top, shaded along the bottom. */
  get bevelHi(): string {
    return isCrawler() ? '#454b57' : '#1f1f1f';
  },
  get bevelLo(): string {
    return isCrawler() ? '#08090b' : '#050505';
  },
  /**
   * Scanline texture on the few surfaces that opt in (the session card, the
   * top bar). One SVG pattern per surface, so it is cheap; set false to turn
   * it off everywhere at once.
   */
  texture: true,
  textureColor: '#ffffff',
  textureOpacity: 0.035,
};

/**
 * `hex` mixed toward black by `amount` (0–1). For the darker lip under an
 * accent button, so it reads as the same colour in shadow rather than a new
 * colour. Anything that isn't a 6-digit hex comes back unchanged.
 */
export function shade(hex: string, amount: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const k = 1 - Math.max(0, Math.min(1, amount));
  const n = parseInt(m[1], 16);
  const ch = (sh: number) => Math.round(((n >> sh) & 255) * k).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/**
 * The widest the content column ever gets.
 *
 * Portrait on a phone is narrower than this, so it changes nothing there. In
 * landscape, and on a Fold opened out, it stops a line of text running the
 * full width of the screen — which is unreadable, and makes a phone app look
 * like a stretched phone app.
 */
export const CONTENT_MAX_WIDTH = 640;

/**
 * Styles that read the accent, rebuilt when it or the app's style changes.
 *
 * `StyleSheet.create` runs once, when a file is first loaded, so a style
 * written as `{ backgroundColor: colors.accent }` would keep whatever the
 * accent was at launch. Wrapping the factory defers it to first use and
 * rebuilds it on the first use after the accent changes.
 */
export function themedStyles<T extends object>(factory: () => T): T {
  let built: T | null = null;
  let builtFor = -1;
  const current = (): T => {
    if (!built || builtFor !== paintVersion()) {
      built = factory();
      builtFor = paintVersion();
    }
    return built;
  };
  return new Proxy({} as T, {
    get: (_t, key) => current()[key as keyof T],
    has: (_t, key) => key in current(),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_t, key) => {
      const d = Object.getOwnPropertyDescriptor(current(), key);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
}
