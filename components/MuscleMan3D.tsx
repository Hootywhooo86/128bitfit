import React, { useEffect, useState } from 'react';
import { PanResponder, PixelRatio, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  FRAME_COUNT,
  FRAME_H,
  framePaths,
  frameWidth,
  muscleAtFrame,
  wrapFrame,
  type Pose,
} from '@/lib/muscle-figure/figure3d';
import { MUSCLE_GROUPS, MUSCLE_LABELS, type MuscleGroup, type MuscleTally } from '@/lib/muscle-load';
import { useReduceMotion } from '@/lib/motion';
import { colors, fonts, spacing, themedStyles } from '@/lib/theme';
import { formatSets, MuscleLegend } from '@/components/PixelMuscleMap';

/** How far a finger moves, in points, to turn the figure one step. */
const STEP = 14;
const SPIN_MS = 90;

/**
 * The muscle man in 3D: swipe to turn him, tap a muscle for its sets. Coloured
 * from the same tally, on the same scale, as the flat map.
 */
export function MuscleMan3D({ tally, empty }: { tally: MuscleTally; empty: string }) {
  const [pose, setPose] = useState<Pose>('stand');
  const [frame, setFrame] = useState(0);
  const [left, setLeft] = useState(0);
  const [picked, setPicked] = useState<MuscleGroup | null>(null);
  const still = useReduceMotion();
  const trained = MUSCLE_GROUPS.some((m) => tally[m] > 0);

  const ratio = PixelRatio.get();
  const cell = Math.max(1, Math.round(1.45 * ratio)) / ratio;
  const width = frameWidth(pose);

  const paths = framePaths(pose, frame, tally);

  // One full turn, a step at a time. Touching the figure stops it.
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => {
      setFrame((f) => wrapFrame(f + 1));
      setLeft((n) => n - 1);
    }, SPIN_MS);
    return () => clearTimeout(t);
  }, [left]);

  const [pan] = useState(() => {
    let taken = 0; // steps of this swipe already turned
    return PanResponder.create({
      // Sideways only: up and down still scrolls the page.
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        taken = 0;
        setLeft(0);
      },
      onPanResponderMove: (_, g) => {
        const steps = Math.trunc(-g.dx / STEP);
        const by = steps - taken;
        taken = steps;
        if (by) setFrame((f) => wrapFrame(f + by));
      },
      onPanResponderTerminationRequest: () => false,
    });
  });

  const turn = (by: number) => {
    setLeft(0);
    setFrame((f) => wrapFrame(f + by));
  };
  const onTap = (e: GestureResponderEvent) => {
    const m = muscleAtFrame(pose, frame, e.nativeEvent.locationX / cell, e.nativeEvent.locationY / cell);
    setLeft(0);
    setPicked((prev) => (m && prev !== m ? m : null));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.screen} {...pan.panHandlers}>
        <Pressable
          onPress={onTap}
          accessibilityRole="adjustable"
          accessibilityLabel="Muscle man, turnable"
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => turn(e.nativeEvent.actionName === 'increment' ? 2 : -2)}
        >
          {/* Touches land on the Pressable, so locationX counts from the figure's corner, not a shape's. */}
          <View style={styles.noTouch}>
            <Svg width={width * cell} height={FRAME_H * cell} viewBox={`0 0 ${width} ${FRAME_H}`}>
              {paths.map((p) => (
                <Path key={p.colour} d={p.d} fill={p.colour} />
              ))}
            </Svg>
          </View>
        </Pressable>
      </View>

      <Text style={styles.picked}>
        {picked ? `${MUSCLE_LABELS[picked]} · ${formatSets(tally[picked])}` : 'SWIPE TO TURN · TAP A MUSCLE'}
      </Text>

      <View style={styles.buttons}>
        <Button label={pose === 'flex' ? 'STAND' : 'FLEX'} onPress={() => setPose((p) => (p === 'flex' ? 'stand' : 'flex'))} />
        {still ? (
          <Button label="TURN" onPress={() => turn(2)} />
        ) : (
          <Button label={left > 0 ? 'STOP' : 'SPIN'} onPress={() => setLeft((n) => (n > 0 ? 0 : FRAME_COUNT))} />
        )}
      </View>

      <MuscleLegend />
      {trained ? null : <Text style={styles.note}>{empty}</Text>}
    </View>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.button} onPress={onPress} accessibilityRole="button">
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: spacing.sm },
    noTouch: { pointerEvents: 'none' },
    screen: { alignItems: 'center', backgroundColor: colors.surfaceAlt, borderRadius: 8, paddingVertical: spacing.md },
    picked: { fontFamily: fonts.pixel, fontSize: 10, color: colors.text, textAlign: 'center', letterSpacing: 1 },
    buttons: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
    button: { minWidth: 96, minHeight: 44, borderRadius: 10, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
    buttonText: { fontFamily: fonts.pixel, fontSize: 10, color: colors.text, letterSpacing: 1 },
    note: { color: colors.textDim, fontSize: 12.5, textAlign: 'center', lineHeight: 19, fontFamily: fonts.body },
  })
);
