import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PixelMuscleMap } from '@/components/PixelMuscleMap';
import { useSessionTally } from '@/components/workout/use-session-tally';
import { colors, fonts, spacing, themedStyles } from '@/lib/theme';

/**
 * The muscle map for one workout, at the bottom of the workout screens. It
 * re-reads whenever `version` changes, so ticking a set fills it in.
 *
 * Nothing is drawn until the screen has settled: the first figure takes a
 * moment to build, and opening a workout to log a set must never wait on it.
 */
export function WorkoutMuscleCard({
  sessionId,
  version,
  compact = false,
}: {
  sessionId: string;
  version: string;
  /** Smaller figures and no footnote, for the top of the live workout. */
  compact?: boolean;
}) {
  const { tally, failed } = useSessionTally(sessionId, version);

  return (
    <View style={[styles.card, compact ? styles.compact : null]}>
      <Text style={styles.title}>MUSCLES THIS WORKOUT</Text>
      {failed ? (
        <Text style={styles.error}>Could not read this workout&apos;s sets for the muscle map.</Text>
      ) : tally ? (
        <PixelMuscleMap
          tally={tally}
          width={compact ? 96 : 150}
          compact={compact}
          empty="Tick a set and the muscles it works fill in here."
        />
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    compact: { marginTop: 0, marginBottom: spacing.md, padding: spacing.sm },
    title: { fontFamily: fonts.pixel, fontSize: 10, color: colors.textMuted, letterSpacing: 1.5 },
    error: { color: colors.textMuted, fontSize: 13, fontFamily: fonts.body },
  })
);
