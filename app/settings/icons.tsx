import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PixelIcon } from '@/components/PixelIcon';
import { Card, Label, Screen } from '@/components/ui';
import { GLYPH_TO_ICON, ICON_NAMES } from '@/lib/pixel-icons';
import { colors, fonts, spacing, themedStyles } from '@/lib/theme';

/**
 * Dev-only preview of the pixel icon set. Reachable by URL (/settings/icons),
 * deliberately not linked from any menu.
 */
export default function IconsPreview() {
  const glyphsFor = (name: string) =>
    Object.entries(GLYPH_TO_ICON)
      .filter(([, n]) => n === name)
      .map(([g]) => g)
      .join(' ');
  return (
    <Screen section="ICONS" back>
      <Label>{`PIXEL ICONS · ${ICON_NAMES.length}`}</Label>
      <Card>
        <View style={s.grid}>
          {ICON_NAMES.map((name) => (
            <View key={name} style={s.cell}>
              <PixelIcon name={name} size={24} />
              <Text style={s.name}>{name}</Text>
              <Text style={s.glyphs}>{glyphsFor(name) || ' '}</Text>
            </View>
          ))}
        </View>
      </Card>
      <Label>AT ROW SIZE · ACCENT</Label>
      <Card>
        <View style={s.row}>
          {ICON_NAMES.map((name) => (
            <PixelIcon key={name} name={name} color={colors.accent} />
          ))}
        </View>
      </Card>
    </Screen>
  );
}

const s = themedStyles(() => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '25%', alignItems: 'center', paddingVertical: spacing.md, gap: 4 },
  name: { fontFamily: fonts.pixel, fontSize: 8, color: colors.textMuted, letterSpacing: 0.5 },
  glyphs: { fontFamily: fonts.body, fontSize: 10, color: colors.textDim },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
}));
