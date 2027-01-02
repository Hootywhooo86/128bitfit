import React from 'react';
import { Image, View, type ImageSourcePropType } from 'react-native';

const WORDS = {
  FITPIX: [require('@/assets/crawler/fitpix.png'), 421, 111],
  HOME: [require('@/assets/crawler/home.png'), 333, 113],
  TRAIN: [require('@/assets/crawler/train.png'), 385, 111],
  FUEL: [require('@/assets/crawler/fuel.png'), 321, 111],
  COACH: [require('@/assets/crawler/coach.png'), 410, 109],
  'LEVEL UP!': [require('@/assets/crawler/level-up.png'), 540, 110],
  'FLOOR CLEARED': [require('@/assets/crawler/floor-cleared.png'), 640, 100],
  'LOOT DROP': [require('@/assets/crawler/loot-drop.png'), 504, 100],
} satisfies Record<string, [ImageSourcePropType, number, number]>;

export type Word = keyof typeof WORDS;

/** A word carved out of stone. `shown` (0 to 1) uncovers it from the left. */
export function WordArt({ word, height, shown = 1 }: { word: Word; height: number; shown?: number }) {
  const [source, w, h] = WORDS[word];
  const width = (w / h) * height;
  return (
    <View style={{ width, height }} accessible accessibilityRole="header" accessibilityLabel={word}>
      <View style={{ width: width * shown, height, overflow: 'hidden' }}>
        <Image source={source} style={{ width, height }} />
      </View>
    </View>
  );
}
