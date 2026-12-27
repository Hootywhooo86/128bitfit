import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ExerciseMove } from '@/components/ExerciseMove';
import type { Move } from '@/lib/exercise-moves/moves';
import { workedPaint } from '@/lib/exercise-moves/paint';
import { useReduceMotion } from '@/lib/motion';
import { colors, fonts, spacing, themedStyles } from '@/lib/theme';

/** How to do an exercise: the muscle man showing it, what to do, what to avoid. */
export function MoveGuide({
  move,
  primary,
  secondary,
}: {
  move: Move;
  primary: readonly string[];
  secondary: readonly string[];
}) {
  const [stopped, setStopped] = useState(false);
  const still = useReduceMotion();
  const { width } = useWindowDimensions();

  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.screen}
        onPress={() => setStopped((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={still ? 'Show the other end of the movement' : stopped ? 'Play the movement' : 'Pause the movement'}
      >
        <ExerciseMove
          move={move}
          paint={workedPaint(primary, secondary, colors.accent)}
          width={Math.min(width - spacing.md * 2, 400) - 12}
          paused={stopped}
          end={stopped}
        />
        <Text style={styles.hint}>
          {still ? (stopped ? 'TAP FOR THE START' : 'TAP FOR THE END') : stopped ? 'TAP TO PLAY' : 'TAP TO PAUSE'}
        </Text>
      </Pressable>
      {primary.length > 0 ? (
        <Text style={styles.key}>
          Bright: the muscles it works{secondary.length > 0 ? '. Dimmer: the ones that help' : ''}.
        </Text>
      ) : null}

      <Text style={styles.heading}>DO</Text>
      {move.cues.map((c) => (
        <Line key={c} mark="+" text={c} />
      ))}
      <Text style={styles.heading}>AVOID</Text>
      {move.mistakes.map((c) => (
        <Line key={c} mark="×" text={c} />
      ))}
      <Text style={styles.key}>A general guide. Set the machine to fit you, and stop if something hurts.</Text>
    </View>
  );
}

function Line({ mark, text }: { mark: string; text: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.mark}>{mark}</Text>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginBottom: spacing.lg, gap: 6 },
    screen: { backgroundColor: colors.surfaceAlt, borderRadius: 12, paddingVertical: spacing.sm, alignItems: 'center', gap: 4 },
    hint: { fontFamily: fonts.pixel, fontSize: 10, color: colors.textMuted, letterSpacing: 1 },
    key: { color: colors.textMuted, fontSize: 12.5, lineHeight: 18, fontFamily: fonts.body },
    heading: { fontFamily: fonts.pixel, fontSize: 11, color: colors.text, letterSpacing: 1.5, marginTop: spacing.sm },
    line: { flexDirection: 'row', gap: 10 },
    mark: { color: colors.textMuted, width: 12, lineHeight: 20, textAlign: 'center', fontWeight: '700' },
    text: { color: colors.text, flex: 1, lineHeight: 20, fontFamily: fonts.body },
  })
);
