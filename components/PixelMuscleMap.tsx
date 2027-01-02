import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { IMAGE_H, IMAGE_W, muscleAt, paint, toPaths, type Eyes } from '@/lib/muscle-figure/figure';
import type { Worn } from '@/lib/game/gear';
import { currentGear, useGear } from '@/lib/gear';
import { wornKey } from '@/lib/muscle-figure/dress';
import { drawFigure, FRAME_COUNT, muscleAtFrame } from '@/lib/muscle-figure/figure3d';
import { currentLook, useLook, type AppLook } from '@/lib/look';
import type { View as Side } from '@/lib/muscle-figure/shapes';
import { MUSCLE_GROUPS, MUSCLE_LABELS, type MuscleGroup, type MuscleTally } from '@/lib/muscle-load';
import { useReduceMotion } from '@/lib/motion';
import { colors, fonts, muscleHeat, spacing, themedStyles } from '@/lib/theme';

/**
 * The muscle map: a lit pixel figure, front and back. A trained muscle is
 * coloured whole, in the heat colour for its set count. Grey is untrained.
 * Tap a muscle to see its name and sets.
 *
 * When sets are added the muscles that changed flash white for a moment. An
 * empty map glances about and blinks, waiting to be filled. Both stop with
 * Reduce motion on.
 *
 * Drawn with SVG, one path per colour, at a whole number of physical pixels
 * per figure pixel so every edge lands on the screen's own pixel grid and
 * stays sharp.
 */
export function PixelMuscleMap({
  tally,
  width = 150,
  compact = false,
  empty,
}: {
  tally: MuscleTally;
  /** Roughly how wide each figure should be, in points. */
  width?: number;
  /** Leaves out the footnote once something is trained. */
  compact?: boolean;
  /** Said under the map when nothing has been trained. */
  empty?: string;
}) {
  const [picked, setPicked] = useState<MuscleGroup | null>(null);
  const ratio = PixelRatio.get();
  const cell = Math.max(1, Math.round((width * ratio) / IMAGE_W)) / ratio;
  const still = useReduceMotion();
  const flash = useFlash(tally, still);
  const worked = MUSCLE_GROUPS.filter((m) => tally[m] > 0);
  const eyes = useGlance(worked.length === 0 && !still);
  const key = `${MUSCLE_GROUPS.map((m) => tally[m]).join(',')}|${[...flash].join(',')}`;

  const wear = `${useLook()}${wornKey(useGear())}`;

  const onTap = (side: Side) => (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX / cell;
    const y = e.nativeEvent.locationY / cell;
    const m = showsGear(currentGear(), currentLook()) ? muscleAtFrame('stand', FACING[side], x - 1, y - HAT) : muscleAt(side, x, y);
    setPicked((prev) => (m && prev !== m ? m : null));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.screen}>
        {(['front', 'back'] as const).map((side) => (
          <View key={side} style={styles.col}>
            <Figure
              side={side}
              tally={tally}
              flash={flash}
              eyes={side === 'front' ? eyes : 'ahead'}
              tallyKey={`${wear}|${key}|${side === 'front' ? eyes : ''}`}
              cell={cell}
              onPress={onTap(side)}
            />
            <Text style={styles.caption}>{side.toUpperCase()}</Text>
          </View>
        ))}
      </View>

      {picked ? (
        <Text style={styles.picked}>
          {MUSCLE_LABELS[picked]} · {formatSets(tally[picked])}
        </Text>
      ) : null}

      <MuscleLegend />

      {worked.length === 0 ? (
        <Text style={styles.note}>{empty ?? 'Nothing trained yet. Log a set and the muscles it works fill in.'}</Text>
      ) : compact ? null : (
        <Text style={styles.note}>
          Colour shows how many sets a muscle has had. Grey ones have had none. Tap one for its count.
        </Text>
      )}
    </View>
  );
}

/** Rows kept above the dressed man for what is on his head. */
const HAT = 14;
/** The flat figure has no gear of its own, so the 3D one stands in when there is some to show. */
const showsGear = (worn: Worn, look: AppLook) => look === 'crawler' || Object.keys(worn).length > 0;
/** Which turn of the 3D figure faces each way. */
const FACING: Record<Side, number> = { front: 0, back: FRAME_COUNT / 2 };
const FLASH_MS = 120;
const NO_FLASH: ReadonlySet<MuscleGroup> = new Set();

/**
 * The muscles to flash because sets were just added to them. Nothing flashes
 * for the first tally a map is given: that is loading, not a set landing.
 */
function useFlash(tally: MuscleTally, still: boolean): ReadonlySet<MuscleGroup> {
  const [flash, setFlash] = useState<ReadonlySet<MuscleGroup>>(NO_FLASH);
  const prev = useRef<MuscleTally | null>(null);
  const key = MUSCLE_GROUPS.map((m) => tally[m]).join(',');

  useEffect(() => {
    const from = prev.current;
    prev.current = tally;
    const grew = from ? MUSCLE_GROUPS.filter((m) => tally[m] > from[m]) : [];
    if (still || grew.length === 0) {
      setFlash(NO_FLASH);
      return;
    }
    setFlash(new Set(grew));
    const t = setTimeout(() => setFlash(NO_FLASH), FLASH_MS);
    return () => clearTimeout(t);
    // The key stands in for the tally: a new object with the same counts is not a change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, still]);

  return flash;
}

/** Where the empty figure looks: mostly ahead, now and then aside, a blink. */
const GLANCE: Eyes[] = ['ahead', 'ahead', 'ahead', 'left', 'left', 'ahead', 'ahead', 'closed', 'ahead', 'ahead', 'right', 'right', 'ahead', 'closed'];

function useGlance(active: boolean): Eyes {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setI((n) => (n + 1) % GLANCE.length), 450);
    return () => clearInterval(t);
  }, [active]);
  return active ? GLANCE[i] : 'ahead';
}

export function formatSets(n: number): string {
  if (n <= 0) return 'not trained';
  return `${Number.isInteger(n) ? n : n.toFixed(1)} ${n === 1 ? 'set' : 'sets'}`;
}

/** Repaints only when the counts change, not on every parent render. */
const Figure = React.memo(
  function Figure({
    side,
    tally,
    flash,
    eyes,
    cell,
    onPress,
  }: {
    side: Side;
    tally: MuscleTally;
    flash: ReadonlySet<MuscleGroup>;
    eyes: Eyes;
    tallyKey: string;
    cell: number;
    onPress: (e: GestureResponderEvent) => void;
  }) {
    const in3D = showsGear(useGear(), useLook());
    // Dressed, he is the 3D man in his gear, seen from the front and the back.
    const { paths, pad } = useMemo(
      () => (in3D ? drawFigure('stand', FACING[side], tally) : { paths: toPaths(paint(side, tally, { flash, eyes })), pad: 0 }),
      [in3D, side, tally, flash, eyes]
    );
    // One column of margin, as the flat figure has, and room for a hat.
    const box = in3D ? `${pad - 1} ${pad - HAT} ${IMAGE_W} ${IMAGE_H + HAT}` : `0 0 ${IMAGE_W} ${IMAGE_H}`;
    const tall = in3D ? IMAGE_H + HAT : IMAGE_H;
    return (
      <Pressable onPress={onPress} accessibilityRole="image" accessibilityLabel={`Muscle map, ${side}`}>
        {/* Touches land on the Pressable, so locationX counts from the figure's corner, not a shape's. */}
        <View style={styles.noTouch}>
          <Svg width={IMAGE_W * cell} height={tall * cell} viewBox={box}>
            {paths.map((p) => (
              <Path key={p.colour} d={p.d} fill={p.colour} />
            ))}
          </Svg>
        </View>
      </Pressable>
    );
  },
  (a, b) => a.side === b.side && a.tallyKey === b.tallyKey && a.cell === b.cell
);

/** The fixed set-count scale both muscle figures are painted by. */
export function MuscleLegend() {
  return (
    <View style={styles.legend}>
      <Key colour={muscleHeat.light} label="1–3" />
      <Key colour={muscleHeat.medium} label="4–7" />
      <Key colour={muscleHeat.heavy} label="8+ SETS" />
    </View>
  );
}

function Key({ colour, label }: { colour: string; label: string }) {
  return (
    <View style={styles.key}>
      <View style={[styles.swatch, { backgroundColor: colour }]} />
      <Text style={styles.keyText}>{label}</Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: spacing.sm },
    noTouch: { pointerEvents: 'none' },
    screen: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: spacing.md,
      backgroundColor: colors.surfaceAlt,
      borderRadius: 8,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
    },
    col: { alignItems: 'center', gap: 6 },
    caption: { fontFamily: fonts.pixel, fontSize: 7, color: colors.textDim, letterSpacing: 1.5 },
    picked: { fontFamily: fonts.pixel, fontSize: 10, color: colors.text, textAlign: 'center', letterSpacing: 1 },
    legend: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg },
    key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    swatch: { width: 9, height: 9 },
    keyText: { fontFamily: fonts.pixel, fontSize: 7, color: colors.textDim, letterSpacing: 1 },
    note: { color: colors.textDim, fontSize: 12.5, textAlign: 'center', lineHeight: 19, fontFamily: fonts.body },
  })
);
