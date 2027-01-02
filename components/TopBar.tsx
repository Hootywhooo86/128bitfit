import { useRouter } from 'expo-router';
import { PixelIcon } from './PixelIcon';
import { iconForGlyph } from '@/lib/pixel-icons';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WordArt } from '@/components/crawler/WordArt';
import { useLook } from '@/lib/look';
import { PixelFrame } from '@/components/pixel/PixelFrame';
import { PixelTexture } from '@/components/pixel/PixelTexture';
import { colors, fonts, pixel, themedStyles } from '@/lib/theme';

/**
 * The app's top bar, from prototype/app-shell.html `.bar`.
 *
 * Always "FITPIX" with the section name beneath it in pixel type, never the
 * route's name — the prototype's identity is the brand sitting above every
 * screen, and a stock navigation header reading "Fuel" is what made the ported
 * app stop looking like the prototype.
 *
 * Pixel dressing: the wordmark sits on a framed title plate, the back and
 * settings buttons are small framed keys that drop when pressed, the bar has a
 * faint scanline wash, and its bottom edge is a 2dp rule with a lit line
 * above it. Greys only — the bar is chrome.
 */
export function TopBar({
  section,
  onBack,
  right = 'gear',
}: {
  section: string;
  onBack?: () => void;
  right?: 'gear' | 'none';
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const crawler = useLook() === 'crawler';

  return (
    <View style={[s.bar, { paddingTop: insets.top, height: 62 + insets.top }]}>
      <PixelTexture />
      <View style={s.side}>
        {onBack ? <BarKey glyph="‹" label="Back" onPress={onBack} /> : null}
      </View>

      <View style={s.mid}>
        {/* Beside the wordmark, not above it: stacked, the three lines are
            taller than the 62px bar and the section name was clipped. */}
        <View style={s.plate}>
          <PixelFrame
            border={colors.borderBright}
            fill={colors.surface}
            hi={pixel.bevelHi}
            lo={pixel.bevelLo}
          />
          {crawler ? (
            <WordArt word="FITPIX" height={20} />
          ) : (
            <>
              <Image source={require('@/assets/brand/logo-topbar.png')} style={s.logo} />
              <Text style={s.ttl}>FITPIX</Text>
            </>
          )}
        </View>
        <Text style={s.sub}>{section.toUpperCase()}</Text>
      </View>

      <View style={[s.side, s.right]}>
        {right === 'gear' ? (
          <BarKey glyph="gear" label="Settings" onPress={() => router.push('/settings')} />
        ) : null}
      </View>
      <View style={s.ruleHi} />
    </View>
  );
}

/** A framed square key: 44dp to tap, 34dp drawn, drops `pixel.press` when held. */
function BarKey({ glyph, label, onPress }: { glyph: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      style={s.btn}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {({ pressed }) => (
        <View style={[s.key, pressed && s.keyDown]}>
          <PixelFrame
            border={pressed ? colors.borderBright : colors.border}
            fill={colors.surface}
            hi={pixel.bevelHi}
            lo={pixel.bevelLo}
          />
          {iconForGlyph(glyph) && glyph !== "‹" ? (
            <PixelIcon name={iconForGlyph(glyph)!} size={16} color={colors.text} />
          ) : (
            <Text style={s.btnT}>{glyph}</Text>
          )}
        </View>
      )}
    </Pressable>
  );
}

const s = themedStyles(() => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderBottomWidth: pixel.border,
    borderBottomColor: colors.border,
    paddingHorizontal: 6,
  },
  side: { width: 54, alignItems: 'flex-start', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  key: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  keyDown: { transform: [{ translateY: pixel.press }] },
  btnT: { color: colors.text, fontSize: 20, lineHeight: 24 },
  mid: { flex: 1, alignItems: 'center' },
  plate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  /** One lit line along the top of the bottom rule: the bar's bevel. */
  ruleHi: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: pixel.bevelHi,
  },
  logo: { width: 20, height: 20 },
  ttl: { fontFamily: fonts.pixel, fontSize: 12.5, letterSpacing: 1, color: colors.text },
  sub: {
    fontFamily: fonts.pixel,
    fontSize: 9,
    color: colors.textDim,
    marginTop: 4,
    letterSpacing: 1.5,
  },
}));
