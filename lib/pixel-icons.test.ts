import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GLYPH_TO_ICON, ICON_GRID, ICON_NAMES, PIXEL_ICONS, iconForGlyph, iconPath, iconRuns } from './pixel-icons';

const root = path.resolve(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.(tsx?|jsx?)$/.test(e.name) ? [p] : [];
  });
}

/** Every string literal passed as an icon: `icon="▥"`, `icon: '✦'`, `icon={x ? '✓' : '◇'}`. */
function glyphsInSource(): Map<string, string> {
  const found = new Map<string, string>();
  const files = ['app', 'components'].flatMap((d) => sourceFiles(path.join(root, d)));
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const exprs = [
      ...src.matchAll(/\bicon(?:=|:\s*)(?:"([^"]*)"|'([^']*)')/g),
      ...src.matchAll(/\bicon=\{([^}]*)\}/g),
    ];
    for (const m of exprs) {
      const literals = m[0].includes('{') ? [...m[1].matchAll(/'([^']*)'|"([^"]*)"/g)].map((l) => l[1] ?? l[2]) : [m[1] ?? m[2]];
      for (const g of literals) if (g) found.set(g, path.relative(root, file));
    }
  }
  return found;
}

describe('pixel icon bitmaps', () => {
  it.each(ICON_NAMES)('%s is a %i-square grid of . and #', (name) => {
    const rows = PIXEL_ICONS[name];
    expect(rows).toHaveLength(ICON_GRID);
    for (const row of rows) {
      expect(row).toHaveLength(ICON_GRID);
      expect(row).toMatch(/^[.#]+$/);
    }
    expect(rows.join('')).toContain('#');
  });

  it('turns rows into runs that cover exactly the lit pixels', () => {
    for (const name of ICON_NAMES) {
      const lit = PIXEL_ICONS[name].join('').split('').filter((c) => c === '#').length;
      expect(iconRuns(name).reduce((n, r) => n + r.w, 0)).toBe(lit);
      expect(iconPath(name).startsWith('M')).toBe(true);
    }
  });

  it('has no two icons drawn the same', () => {
    const seen = new Set(ICON_NAMES.map((n) => PIXEL_ICONS[n].join('')));
    expect(seen.size).toBe(ICON_NAMES.length);
  });
});

describe('glyph mapping', () => {
  it('maps every glyph to a real icon', () => {
    for (const icon of Object.values(GLYPH_TO_ICON)) expect(ICON_NAMES).toContain(icon);
  });

  it('covers every icon glyph used in app/ and components/', () => {
    const missing = [...glyphsInSource()].filter(([g]) => iconForGlyph(g) === null).map(([g, f]) => `${g} (${f})`);
    expect(missing).toEqual([]);
  });

  it('returns null for unknown glyphs and passes icon names through', () => {
    expect(iconForGlyph('RN')).toBeNull();
    expect(iconForGlyph('')).toBeNull();
    expect(iconForGlyph(undefined)).toBeNull();
    expect(iconForGlyph('dumbbell')).toBe('dumbbell');
    expect(iconForGlyph('▥')).toBe('chart');
  });
});
