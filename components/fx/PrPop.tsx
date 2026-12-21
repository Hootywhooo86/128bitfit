import React from 'react';
import { View } from 'react-native';
import { PR_GLYPH, PR_POP_RISE } from '@/lib/fx-sprites';
import { useFrames, useReduceMotion } from '@/lib/motion';
import { PixelBurst } from './PixelBurst';
import { PixelGrid } from './PixelGrid';

/**
 * A pixel "PR!" that jumps up out of whatever it sits in — the tick of a set
 * that just beat the exercise's best — with a burst of sparks behind it, then
 * blinks out. The trophy badge that stays is the record; this is the moment.
 *
 * Accent and greys only, never the heat colours. Touches nothing: it is
 * drawn over the row with pointer events off, so the next tap lands.
 * Remount it (change its key) to play it again. Nothing with Reduce motion on.
 */
export function PrPop({ color, px = 2 }: { color: string; px?: number }) {
  const still = useReduceMotion();
  const frame = useFrames(PR_POP_RISE.length + 1, 70, !still, false);
  if (still || frame >= PR_POP_RISE.length) return null;
  const rise = PR_POP_RISE[frame];
  const w = PR_GLYPH[0].length * px;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: 0, width: 0, height: 0, overflow: 'visible' }}>
      {frame < 4 ? <PixelBurst color={color} /> : null}
      {rise == null ? null : (
        <PixelGrid
          rows={PR_GLYPH}
          palette={{ '#': color, '+': '#000000' }}
          px={px}
          style={{ position: 'absolute', left: -Math.round(w / 2), top: rise - PR_GLYPH.length * px }}
        />
      )}
    </View>
  );
}
