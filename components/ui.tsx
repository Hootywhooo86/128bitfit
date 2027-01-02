import { useRouter } from 'expo-router';
import { PixelIcon } from './PixelIcon';
import { iconForGlyph } from '@/lib/pixel-icons';
import React from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { PixelFrame, PixelSegments } from '@/components/pixel/PixelFrame';
import { TabBanner } from '@/components/crawler/TabBanner';
import { PixelGrid } from '@/components/fx/PixelGrid';
import { TopBar } from '@/components/TopBar';
import { useAccent } from '@/lib/accent';
import type { Tab } from '@/lib/crawler-lines';
import { isCrawler, useLook } from '@/lib/look';
import { CONTENT_MAX_WIDTH, colors, fonts, pixel, shade, spacing, themedStyles } from '@/lib/theme';

/**
 * The shell's building blocks, ported from prototype/app-shell.html.
 *
 * CLAUDE.md makes that prototype the visual spec, so each of these maps to one
 * of its CSS classes and the mapping is named in the comment. Screens are
 * assembled from these rather than restyled individually, which is what stopped
 * the app looking like the prototype the first time.
 *
 * The 128-bit look lives here too, so every screen gets it at once: boxes are
 * PixelFrames (hard 2dp border, notched corners, a 1dp bevel) instead of
 * rounded rectangles; bars are rows of blocks; and a press drops the control by
 * `pixel.press` instead of fading it. All greys — the accent appears only
 * where it already did (buttons, the session card, active state, fills).
 */

/**
 * The page frame: the pixel top bar, then `main` — 14px gutters and enough
 * bottom padding to clear the tab bar, as in the prototype.
 */
export function Screen({
  section,
  children,
  back,
  right,
  scroll = true,
  onRefresh,
  refreshing = false,
  tab,
}: {
  section: string;
  children: React.ReactNode;
  back?: boolean;
  right?: 'gear' | 'none';
  scroll?: boolean;
  /** Pull down to re-read. Omit on screens with nothing to re-read. */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** One of the four tabs: the Crawler style hangs its name over the door. */
  tab?: Tab;
}) {
  const router = useRouter();
  // Keyed on the accent and style so a change repaints the screen's content
  // without resetting navigation: styles are rebuilt on the remount.
  const look = useLook();
  const paint = `${useAccent()}:${look}`;
  const bar = (
    <TopBar
      key={look}
      section={section}
      right={right}
      onBack={back ? () => (router.canGoBack() ? router.back() : router.replace('/')) : undefined}
    />
  );
  if (!scroll) {
    // Fills the height rather than sizing to content, so a screen whose body is
    // a list or a camera has a bounded parent to lay itself out in.
    //
    // The scrolling variant reserves 104px at the bottom to clear the tab bar,
    // which a non-scrolling screen does not want: its content is already
    // bounded, so that padding is just dead space above the keyboard. These are
    // pushed screens with no tab bar under them.
    return (
      <View style={s.screen}>
        {bar}
        <View key={paint} style={[s.main, s.fill, s.noTabGap]}>{children}</View>
      </View>
    );
  }
  return (
    <View style={s.screen}>
      {bar}
      <ScrollView
        key={paint}
        style={s.screen}
        contentContainerStyle={s.main}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              // The spinner has to be visible on a black background; the
              // platform default is a dark grey that vanishes into it.
              tintColor={colors.textMuted}
              colors={[colors.accent]}
              progressBackgroundColor={colors.surface}
            />
          ) : undefined
        }
      >
        {tab && look === 'crawler' ? <TabBanner tab={tab} /> : null}
        {children}
      </ScrollView>
    </View>
  );
}

/** The Crawler style's marker beside a section label. */
const SKULL = ['.#####.', '#######', '#..#..#', '#..#..#', '###.###', '.#####.', '.#.#.#.'];

/** `.lbl` — the pixel section label above a block, led by one square pixel. */
export function Label({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[s.lblWrap, style]}>
      {isCrawler() ? <PixelGrid rows={SKULL} palette={{ '#': colors.textMuted }} px={1.5} /> : <View style={s.lblPip} />}
      <Text style={s.lbl}>{children}</Text>
    </View>
  );
}

/** The standard grey frame every box shares; brighter while pressed. */
function BoxFrame({ pressed = false, texture }: { pressed?: boolean; texture?: boolean }) {
  return (
    <PixelFrame
      border={pressed ? colors.borderBright : colors.border}
      fill={colors.surface}
      hi={pixel.bevelHi}
      lo={pixel.bevelLo}
      texture={texture}
      rivets
    />
  );
}

/** `.card` */
export function Card({
  children,
  style,
  onPress,
  texture = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  /** A faint scanline wash. Off unless asked for; see PixelTexture. */
  texture?: boolean;
}) {
  if (onPress) {
    return (
      <Pressable style={({ pressed }) => [s.card, pressed && s.pushed, style]} onPress={onPress}>
        {({ pressed }) => (
          <>
            <BoxFrame pressed={pressed} texture={texture} />
            {children}
          </>
        )}
      </Pressable>
    );
  }
  return (
    <View style={[s.card, style]}>
      <BoxFrame texture={texture} />
      {children}
    </View>
  );
}

/** `.ch` — a card's header: pixel title left, muted note right. */
export function CardHead({ title, note }: { title: string; note?: string }) {
  return (
    <View style={s.ch}>
      <Text style={s.chT}>{title}</Text>
      {note ? <Text style={s.chS}>{note}</Text> : null}
    </View>
  );
}

/** `.mrow` — the tappable list row the whole app is built from. */
export function MenuRow({
  icon,
  name,
  sub,
  value,
  onPress,
  href,
}: {
  icon?: string;
  name: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  href?: string;
}) {
  const router = useRouter();
  const press = onPress ?? (href ? () => router.push(href as never) : undefined);
  return (
    <Pressable style={({ pressed }) => [s.mrow, pressed && s.pushed]} onPress={press}>
      {({ pressed }) => (
        <>
          <BoxFrame pressed={pressed} />
          {icon ? (
            iconForGlyph(icon) ? (
              <View style={s.mrowIcBox}>
                <PixelIcon name={iconForGlyph(icon)!} size={16} color={colors.textMuted} />
              </View>
            ) : (
              <Text style={s.mrowIc}>{icon}</Text>
            )
          ) : null}
          <View style={s.mrowTx}>
            <Text style={s.mrowN}>{name}</Text>
            {sub ? <Text style={s.mrowS}>{sub}</Text> : null}
          </View>
          {value ? <Text style={s.mrowV}>{value}</Text> : null}
          <PixelChevron />
        </>
      )}
    </Pressable>
  );
}

/** `.st3` — three stat tiles across. A null value shows a dash, never a zero. */
export function Stat3({
  items,
}: {
  items: {
    value: string | null;
    label: string;
    /** A tile with these is a button: tap opens more, hold offers an action. */
    onPress?: () => void;
    onLongPress?: () => void;
  }[];
}) {
  return (
    <View style={s.st3}>
      {items.map((it) =>
        it.onPress || it.onLongPress ? (
          <Pressable
            key={it.label}
            style={({ pressed }) => [s.st3Cell, pressed && s.pushed]}
            onPress={it.onPress}
            onLongPress={it.onLongPress}
            accessibilityRole="button"
            accessibilityLabel={`${it.label}: ${it.value ?? 'no reading'}`}
          >
            {({ pressed }) => (
              <>
                <BoxFrame pressed={pressed} />
                <Text style={s.st3B}>{it.value ?? '–'}</Text>
                <Text style={s.st3S}>{it.label} ›</Text>
              </>
            )}
          </Pressable>
        ) : (
          <View key={it.label} style={s.st3Cell}>
            <BoxFrame />
            <Text style={s.st3B}>{it.value ?? '–'}</Text>
            <Text style={s.st3S}>{it.label}</Text>
          </View>
        )
      )}
    </View>
  );
}

/** `.sess` — the accented "start a workout" card. */
export function SessionCard({
  title,
  sub,
  action,
  onPress,
}: {
  title: string;
  sub: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={s.sess}>
      <PixelFrame
        border={colors.accent}
        fill={colors.surface}
        hi={pixel.bevelHi}
        lo={pixel.bevelLo}
        texture
        rivets
      />
      <Text style={s.sessN}>{title}</Text>
      <Text style={s.sessS}>{sub}</Text>
      <PixelButton label={action} onPress={onPress} style={s.sessBtnWrap} />
    </View>
  );
}

/**
 * The chunky accent button: a face sitting on a darker lip of the same
 * colour. Pressing drops the face onto the lip — the press reads as a key
 * going down, not a fade.
 */
export function PixelButton({
  label,
  onPress,
  style,
}: {
  label: string;
  onPress: () => void;
  style?: ViewStyle;
}) {
  const lip = shade(colors.accent, 0.45);
  return (
    <Pressable
      style={[s.pbtn, style]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {({ pressed }) => (
        <>
          <PixelFrame border={lip} fill={lip} style={s.pbtnLipBox} />
          <View style={[s.pbtnFace, pressed && s.pbtnFaceDown]}>
            <PixelFrame border={colors.accent} fill={colors.accent} />
            <Text style={s.sessBtnT}>{label}</Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

/** Grid cells of the chevron, three wide and five tall. */
const CHEVRON = [
  [0, 0],
  [1, 1],
  [2, 2],
  [1, 3],
  [0, 4],
] as const;

/** `›` drawn as pixels, so it sits on the grid with everything else. */
function PixelChevron() {
  return (
    <View style={s.chev}>
      {CHEVRON.map(([x, y]) => (
        <View key={`${x}${y}`} style={[s.chevPx, { left: x * pixel.unit, top: y * pixel.unit }]} />
      ))}
    </View>
  );
}

/** `.mac` — one macro row: label, value over target, and a bar. */
export function MacroBar({
  label,
  value,
  target,
  tone = 'p',
  partial = false,
}: {
  label: string;
  value: number | null;
  target: number;
  tone?: 'p' | 'c' | 'f';
  /** At least one of today's logs has no figure for this macro. */
  partial?: boolean;
}) {
  const pct = value == null || target <= 0 ? 0 : Math.min(100, (value / target) * 100);
  const fill = tone === 'p' ? colors.accent : tone === 'c' ? '#9a9a9a' : '#5e5e5e';
  return (
    <View style={s.mac}>
      <View style={s.macL}>
        <Text style={s.macLabel}>{label}</Text>
        <Text style={s.macVal}>
          {/*
            A leading + says the real figure is at least this: something logged
            today has no value for this macro, so the sum is a floor.
          */}
          {value == null ? '–' : `${partial ? '+' : ''}${Math.round(value)}`} /{' '}
          {Math.round(target)}g
        </Text>
      </View>
      <PixelSegments pct={pct} height={6} color={fill} track={colors.track} count={24} />
    </View>
  );
}

/** `.jbar` — a plain progress bar, as a row of accent blocks. */
export function Bar({ pct, height = 11 }: { pct: number; height?: number }) {
  return <PixelSegments pct={pct} height={height} color={colors.accent} track={colors.track} />;
}

/** `.qa` — the row of square quick-action buttons on Fuel. */
export function QuickActions({
  items,
}: {
  items: { icon: string; label: string; onPress: () => void }[];
}) {
  return (
    <View style={s.qa}>
      {items.map((it) => (
        <Pressable
          key={it.label}
          style={({ pressed }) => [s.qaBtn, pressed && s.pushed]}
          onPress={it.onPress}
        >
          {({ pressed }) => (
            <>
              <PixelFrame
                border={pressed ? colors.accent : colors.border}
                fill={colors.surface}
                hi={pixel.bevelHi}
                lo={pixel.bevelLo}
              />
              {iconForGlyph(it.icon) ? (
                <View style={s.qaIcBox}>
                  <PixelIcon name={iconForGlyph(it.icon)!} size={20} color={pressed ? colors.accent : colors.text} />
                </View>
              ) : (
                <Text style={s.qaIc}>{it.icon}</Text>
              )}
              <Text style={s.qaTx}>{it.label}</Text>
            </>
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** `.note` — a muted paragraph with a rule down its left edge. */
export function Note({ children }: { children: React.ReactNode }) {
  return (
    <View style={s.note}>
      <Text style={s.noteT}>{children}</Text>
    </View>
  );
}

const s = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  main: {
    padding: spacing.md,
    paddingBottom: 104,
    // Landscape and unfolded screens: keep the column readable and centred
    // rather than stretching every row to the full width.
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
  },
  fill: { flex: 1 },
  noTabGap: { paddingBottom: spacing.md },
  lblWrap: {
    marginTop: spacing.lg,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lblPip: { width: pixel.unit * 2, height: pixel.unit * 2, backgroundColor: colors.textDim },
  lbl: {
    fontFamily: fonts.pixel,
    fontSize: 8,
    color: colors.textDim,
    letterSpacing: 1.5,
  },
  // Boxes paint nothing themselves: the PixelFrame inside them is the border
  // and the background. Padding grows by one to sit clear of the 2dp border.
  card: {
    padding: spacing.md + 1,
    marginBottom: 10,
  },
  pushed: { transform: [{ translateY: pixel.press / 2 }] },
  ch: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 13,
  },
  chT: { fontFamily: fonts.pixel, fontSize: 9, letterSpacing: 1, color: colors.text },
  chS: { fontSize: 12, color: colors.textMuted, fontFamily: fonts.body },

  mrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 16,
    paddingHorizontal: spacing.md + 1,
    marginBottom: spacing.sm,
  },
  mrowIcBox: { width: 26, alignItems: 'center', justifyContent: 'center' },
  qaIcBox: { alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  mrowIc: { width: 26, textAlign: 'center', fontSize: 15, color: colors.textMuted },
  mrowTx: { flex: 1, minWidth: 0 },
  mrowN: { fontSize: 15, fontFamily: fonts.bodySemi, color: colors.text, lineHeight: 20 },
  mrowS: { fontSize: 12.5, color: colors.textDim, marginTop: 5, lineHeight: 18, fontFamily: fonts.body },
  mrowV: { fontSize: 12.5, color: colors.textMuted, fontFamily: fonts.body },
  chev: { width: pixel.unit * 3, height: pixel.unit * 5 },
  chevPx: {
    position: 'absolute',
    width: pixel.unit,
    height: pixel.unit,
    backgroundColor: colors.textDim,
  },

  st3: { flexDirection: 'row', gap: spacing.sm },
  st3Cell: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 7,
    alignItems: 'center',
  },
  st3B: { fontSize: 21, fontFamily: fonts.bodyBold, color: colors.text, letterSpacing: -0.6 },
  st3S: {
    fontFamily: fonts.pixel,
    fontSize: 7,
    color: colors.textDim,
    letterSpacing: 1,
    marginTop: 5,
  },

  sess: {
    padding: 16,
    marginBottom: 10,
  },
  sessN: { fontFamily: fonts.pixel, fontSize: 11, letterSpacing: 1, color: colors.text },
  sessS: { fontSize: 12.5, color: colors.textMuted, marginTop: 7, fontFamily: fonts.body },
  sessBtnWrap: { marginTop: 13 },
  // The face is the button; the lip is `pixel.press` of darker accent under
  // it, which the face covers when pressed.
  pbtn: { paddingBottom: pixel.press },
  pbtnLipBox: { top: pixel.press },
  pbtnFace: { paddingVertical: 14, alignItems: 'center' },
  pbtnFaceDown: { transform: [{ translateY: pixel.press }] },
  sessBtnT: { fontFamily: fonts.pixel, fontSize: 10, color: colors.onAccent, letterSpacing: 1 },

  mac: { marginBottom: 11 },
  macL: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  macLabel: { fontSize: 12, color: colors.textMuted, fontFamily: fonts.body },
  macVal: { fontSize: 12, color: colors.text, fontFamily: fonts.bodySemi },

  qa: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  qaBtn: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 3,
    alignItems: 'center',
    gap: 6,
  },
  qaIc: { fontSize: 16, color: colors.textMuted, lineHeight: 18 },
  qaTx: { fontFamily: fonts.pixel, fontSize: 7, color: colors.textMuted, letterSpacing: 0.5 },

  note: { borderLeftWidth: 2, borderLeftColor: colors.borderBright, paddingLeft: 11 },
  noteT: { fontSize: 12.5, color: colors.textMuted, lineHeight: 21, fontFamily: fonts.body },
}));
