import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WordArt } from '@/components/crawler/WordArt';
import { useLook } from '@/lib/look';
import { useFrames, useReduceMotion } from '@/lib/motion';
import { colors, fonts, themedStyles } from '@/lib/theme';

const BLOCKS = 12;
const BLINKS = 6;

/**
 * The level-up moment: an XP bar fills block by block, then LEVEL UP! blinks
 * like an arcade cabinet and stays. With Reduce motion on, it starts full.
 */
export function LevelUpTitle({ color }: { color: string }) {
  const still = useReduceMotion();
  const crawler = useLook() === 'crawler';
  const frame = useFrames(BLOCKS + BLINKS + 1, 55, !still, false);
  const filled = still ? BLOCKS : Math.min(BLOCKS, frame + 1);
  const blinking = !still && frame >= BLOCKS && frame < BLOCKS + BLINKS;
  const titleOn = still || (frame >= BLOCKS && (!blinking || (frame - BLOCKS) % 2 === 1));
  return (
    <View style={s.wrap}>
      {crawler ? (
        <View style={{ opacity: titleOn ? 1 : 0 }}>
          <WordArt word="LEVEL UP!" height={46} />
        </View>
      ) : (
        <Text style={[s.title, { color, opacity: titleOn ? 1 : 0 }]}>LEVEL UP!</Text>
      )}
      <View style={s.bar}>
        {Array.from({ length: BLOCKS }, (_, i) => (
          <View key={i} style={[s.block, { backgroundColor: i < filled ? color : colors.track }]} />
        ))}
      </View>
    </View>
  );
}

const s = themedStyles(() => StyleSheet.create({
  wrap: { alignItems: 'center', gap: 10 },
  title: { fontFamily: fonts.pixelBold, fontSize: 28, letterSpacing: 2 },
  bar: { flexDirection: 'row', gap: 2, padding: 2, borderWidth: 2, borderColor: colors.borderBright },
  block: { width: 12, height: 10 },
}));
