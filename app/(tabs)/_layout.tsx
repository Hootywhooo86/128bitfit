import { Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PixelTexture } from '@/components/pixel/PixelTexture';
import { useAccent } from '@/lib/accent';
import { colors, fonts, pixel, themedStyles } from '@/lib/theme';

/**
 * Bottom tabs from prototype/app-shell.html `.tabs`: four pixel-type words, no
 * icons, the active one in the accent. Each screen draws its own TopBar, so the
 * stock header is off everywhere.
 *
 * The active tab also gets a stepped accent bar under its word — a wide row of
 * pixels with a narrower one on top, like a pedestal — so the selection reads
 * by shape as well as colour. Inactive tabs keep an empty slot the same size,
 * so the words never shift when the selection moves.
 */
function TabLabel({ label, focused }: { label: string; focused: boolean }) {
  return (
    <View style={s.tabWrap}>
      <Text style={[s.tab, focused && s.tabOn]}>{label}</Text>
      <View style={s.under}>
        <View style={[s.underTop, focused && s.underOn]} />
        <View style={[s.underBase, focused && s.underOn]} />
      </View>
    </View>
  );
}

/** The bar's face: a faint scanline wash and one lit line under the top rule. */
function TabBarBackground() {
  return (
    <View style={s.bg}>
      <PixelTexture />
      <View style={s.bgHi} />
    </View>
  );
}

/** A crash here shows a screen with Try again, instead of closing the app. */
export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';

export default function TabLayout() {
  // The labels read the accent; without this they keep the old one until the
  // next tab switch.
  useAccent();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: {
          backgroundColor: colors.bar,
          borderTopColor: colors.border,
          borderTopWidth: pixel.border,
          height: 74,
          paddingTop: 10,
          elevation: 0,
        },
        tabBarShowLabel: false,
        tabBarBackground: TabBarBackground,
      }}
    >
      {(
        [
          ['index', 'HOME'],
          ['train', 'TRAIN'],
          ['fuel', 'FUEL'],
          ['coach', 'COACH'],
        ] as const
      ).map(([name, label]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            tabBarIcon: ({ focused }) => <TabLabel label={label} focused={focused} />,
          }}
        />
      ))}
    </Tabs>
  );
}

const s = themedStyles(() => StyleSheet.create({
  tab: {
    fontFamily: fonts.pixel,
    fontSize: 11.5,
    letterSpacing: 1,
    color: colors.textDim,
    textAlign: 'center',
    width: 90,
  },
  tabOn: { color: colors.accent },
  tabWrap: { alignItems: 'center', gap: 6 },
  under: { alignItems: 'center' },
  underTop: { width: pixel.unit * 12, height: pixel.unit, backgroundColor: 'transparent' },
  underBase: { width: pixel.unit * 16, height: pixel.unit, backgroundColor: 'transparent' },
  underOn: { backgroundColor: colors.accent },
  bg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bar },
  bgHi: { height: 1, backgroundColor: pixel.bevelHi },
}));
