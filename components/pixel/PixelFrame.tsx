import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { pixel } from '@/lib/theme';
import { PixelTexture } from './PixelTexture';
import { litSegments } from './segments';

/**
 * A pixel-art box: hard border, one-step notched corners, a 1dp bevel.
 *
 * Drawn behind its parent's children as absolutely placed rectangles rather
 * than an SVG, so it needs no measuring pass and lays out with the parent on
 * the first frame. Two overlapping rectangles in the border colour make the
 * notched silhouette; two in the fill colour, inset by the border, make the
 * notched face — where they leave a corner uncovered, the border shows
 * through as the inner corner pixel. Four views, six with the bevel.
 *
 * The parent supplies the size and padding and must not paint its own
 * background or border, or the notches fill back in.
 */
export function PixelFrame({
  border,
  fill,
  hi,
  lo,
  width = pixel.border,
  step = pixel.step,
  texture = false,
  style,
}: {
  border: string;
  fill: string;
  /** Bevel highlight along the top edge, inside the border. */
  hi?: string;
  /** Bevel shadow along the bottom edge, inside the border. */
  lo?: string;
  width?: number;
  step?: number;
  /** A faint scanline wash over the face. See PixelTexture. */
  texture?: boolean;
  /** Override the default full-bleed placement (absoluteFill). */
  style?: ViewStyle;
}) {
  const g = geometry(width, step);
  return (
    <View style={[StyleSheet.absoluteFill, g.none, style]}>
      <View style={[g.outerV, { backgroundColor: border }]} />
      <View style={[g.outerH, { backgroundColor: border }]} />
      <View style={[g.innerV, { backgroundColor: fill }]} />
      <View style={[g.innerH, { backgroundColor: fill }]} />
      {hi ? <View style={[g.hi, { backgroundColor: hi }]} /> : null}
      {lo ? <View style={[g.lo, { backgroundColor: lo }]} /> : null}
      {texture ? <PixelTexture style={g.face} /> : null}
    </View>
  );
}

/**
 * A segmented progress bar: a row of blocks, lit from the left.
 *
 * Gaps are real gaps, not lines painted in a guessed background colour, so the
 * bar sits on a card, the page or anything else. See `litSegments` for how a
 * percentage becomes a block count without hiding a small amount or
 * overstating a nearly-full one.
 */
export function PixelSegments({
  pct,
  height,
  color,
  track,
  count = 20,
  gap = pixel.unit,
}: {
  pct: number;
  height: number;
  color: string;
  track: string;
  count?: number;
  gap?: number;
}) {
  const lit = litSegments(pct, count);
  const blocks: React.ReactNode[] = [];
  for (let i = 0; i < count; i++) {
    blocks.push(
      <View key={i} style={[seg.block, { backgroundColor: i < lit ? color : track }]} />
    );
  }
  return <View style={[seg.row, { height, gap }]}>{blocks}</View>;
}

const seg = StyleSheet.create({
  row: { flexDirection: 'row', width: '100%' },
  block: { flex: 1, height: '100%' },
});

type Geometry = ReturnType<typeof buildGeometry>;
const cache = new Map<string, Geometry>();

/** The frame's rectangles depend only on width and step, so build each pair once. */
function geometry(b: number, p: number): Geometry {
  const key = `${b}:${p}`;
  let g = cache.get(key);
  if (!g) {
    g = buildGeometry(b, p);
    cache.set(key, g);
  }
  return g;
}

function buildGeometry(b: number, p: number) {
  return StyleSheet.create({
    none: { pointerEvents: 'none' },
    outerV: { position: 'absolute', left: p, right: p, top: 0, bottom: 0 },
    outerH: { position: 'absolute', left: 0, right: 0, top: p, bottom: p },
    innerV: { position: 'absolute', left: b + p, right: b + p, top: b, bottom: b },
    innerH: { position: 'absolute', left: b, right: b, top: b + p, bottom: b + p },
    hi: { position: 'absolute', left: b + p, right: b + p, top: b, height: 1 },
    lo: { position: 'absolute', left: b + p, right: b + p, bottom: b, height: 1 },
    face: { left: b, right: b, top: b, bottom: b },
  });
}
