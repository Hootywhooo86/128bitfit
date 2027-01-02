import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { lineFor, LINES, type Tab } from '@/lib/crawler-lines';
import { colors, fonts, themedStyles } from '@/lib/theme';
import { Torch } from './Torch';
import { WordArt, type Word } from './WordArt';

const WORD: Record<Tab, Word> = { home: 'HOME', train: 'TRAIN', fuel: 'FUEL', coach: 'COACH' };

/** The carved name over a tab's door, between two torches. Crawler style only. */
export function TabBanner({ tab }: { tab: Tab }) {
  return (
    <View style={s.wrap}>
      <View style={s.row}>
        <Torch height={62} />
        <WordArt word={WORD[tab]} height={44} />
        <Torch height={62} right />
      </View>
      <Text style={s.line}>{lineFor(LINES[tab])}</Text>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    wrap: { alignItems: 'center', marginBottom: 14, gap: 6 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    line: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
  })
);
