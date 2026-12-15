import React from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { REPDB } from 'repdb-generated';
import { Card, CardHead, Label, Note, Screen } from '@/components/ui';
import { REPDB_CREDIT, REPDB_URL } from '@/lib/exercise-images';
import { colors, spacing, themedStyles } from '@/lib/theme';

type Credit = { title: string; licence: string; body: string; url: string; linkText: string };

const CREDITS: Credit[] = [
  {
    title: 'USDA FoodData Central',
    licence: 'Public domain (CC0)',
    body: 'Foundation Foods, SR Legacy and FNDDS survey foods, bundled for offline search, with their household portions. Also the optional online search of USDA branded foods.',
    url: 'https://fdc.nal.usda.gov/',
    linkText: 'fdc.nal.usda.gov',
  },
  {
    title: 'Canadian Nutrient File (2026)',
    licence: 'Open Government Licence – Canada',
    body: 'Contains information licensed under the Open Government Licence – Canada. Health Canada’s Canadian-analysed and Canada-adjusted foods, bundled offline with their measures. Health Canada does not endorse this app.',
    url: 'https://open.canada.ca/en/open-government-licence-canada',
    linkText: 'Open Government Licence – Canada',
  },
  {
    title: 'Open Food Facts',
    licence: 'Open Database License (ODbL)',
    body: 'Barcode lookups and online product search. Data © Open Food Facts contributors, available under the ODbL; product images under CC BY-SA. Only products you look up are kept, on this phone.',
    url: 'https://world.openfoodfacts.org/',
    linkText: 'openfoodfacts.org',
  },
  {
    title: 'free-exercise-db',
    licence: 'Public domain (Unlicense)',
    body: 'The exercise library: names, muscles, equipment, instructions and pictures, by yuhonas and contributors.',
    url: 'https://github.com/yuhonas/free-exercise-db',
    linkText: 'github.com/yuhonas/free-exercise-db',
  },
];

function open(url: string) {
  void Linking.openURL(url).catch(() => Alert.alert('Could not open the browser', `The page is ${url}`));
}

/** Settings → About: where the data comes from, and the licences it comes under. */
export default function AboutScreen() {
  return (
    <Screen section="About" back>
      <Text style={s.lead}>
        128BIT FIT is free, and the numbers in it come from open data. These are the sources and the terms they’re shared
        under.
      </Text>
      <Label>DATA</Label>
      {CREDITS.map((c) => (
        <Card key={c.title}>
          <CardHead title={c.title.toUpperCase()} />
          <Text style={s.licence}>{c.licence}</Text>
          <Text style={s.body}>{c.body}</Text>
          <Pressable onPress={() => open(c.url)} accessibilityRole="link">
            <Text style={s.link}>{c.linkText} →</Text>
          </Pressable>
        </Card>
      ))}
      {REPDB.exercises.length > 0 ? (
        <Card>
          <CardHead title="MORE EXERCISES" />
          <Text style={s.body}>{REPDB.exercises.length} more exercises, with pictures:</Text>
          <Pressable onPress={() => open(REPDB_URL)} accessibilityRole="link">
            <Text style={s.link}>{REPDB_CREDIT} →</Text>
          </Pressable>
        </Card>
      ) : null}
      <View style={{ marginTop: spacing.sm }}>
        <Note>
          Estimates (AI nutrition, readiness, training maxes) are labelled as estimates where they appear. Nothing here is
          medical advice.
        </Note>
      </View>
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    lead: { color: colors.textMuted, lineHeight: 20, marginBottom: spacing.sm },
    licence: { color: colors.text, fontWeight: '700', fontSize: 12, marginBottom: 4 },
    body: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
    link: { color: colors.accent, fontWeight: '700', fontSize: 13, marginTop: spacing.sm },
  })
);
