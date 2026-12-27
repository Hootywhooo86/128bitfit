import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getExerciseById } from '@/db/queries';
import type { Exercise } from '@/db/schema';
import {
  REPDB_CREDIT,
  REPDB_URL,
  exerciseImageSource,
  isRepdbExercise,
  parseJsonArray,
} from '@/lib/exercise-images';
import { isUserExercise } from '@/lib/exercise-sources';
import { colors, spacing, themedStyles } from '@/lib/theme';
import { MoveGuide } from '@/components/MoveGuide';
import { moveFor } from '@/lib/exercise-moves/moves';
import { PixelSpinner } from '@/components/fx/PixelSpinner';

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [loading, setLoading] = useState(true);

  // On focus, so coming back from editing shows the new name or photo.
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      void (async () => {
        const row = await getExerciseById(decodeURIComponent(id));
        setExercise(row);
        setLoading(false);
      })();
    }, [id])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <PixelSpinner color={colors.accent} />
      </View>
    );
  }

  if (!exercise) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Exercise not found.</Text>
      </View>
    );
  }

  const primary = parseJsonArray(exercise.primaryMuscles);
  const secondary = parseJsonArray(exercise.secondaryMuscles);
  const move = moveFor(exercise.name);
  const instructions = parseJsonArray(exercise.instructions);
  // Start and end of the movement, where there are two.
  const sources = parseJsonArray(exercise.images)
    .slice(0, 2)
    .map(exerciseImageSource)
    .filter((src): src is NonNullable<typeof src> => src != null);

  return (
    <>
      <Stack.Screen
        options={{
          title: exercise.name,
          // Only what you own. A bundled exercise would have the edit undone
          // by the next catalogue refresh, so the button is not offered.
          headerRight: () =>
            isUserExercise(exercise.category) ? (
              <Pressable
                onPress={() =>
                  router.push(`/exercise/new?id=${encodeURIComponent(exercise.id)}`)
                }
                hitSlop={8}
              >
                <Text style={{ color: colors.accent, fontWeight: '800' }}>Edit</Text>
              </Pressable>
            ) : null,
        }}
      />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 48 }}>
        {move ? <MoveGuide move={move} primary={primary} secondary={secondary} /> : null}
        {sources.length > 0 ? (
          <View style={styles.imageRow}>
            {sources.map((src, i) => (
              <Image key={i} source={src} style={[styles.image, styles.imageHalf]} resizeMode="contain" />
            ))}
          </View>
        ) : isUserExercise(exercise.category) ? (
          // Yours, with no picture yet: the empty box is the way to add one.
          <Pressable
            style={[styles.image, styles.imagePlaceholder]}
            onPress={() => router.push({ pathname: '/exercise/new', params: { id: exercise.id } })}
          >
            <Text style={styles.addPhoto}>＋ Add a photo</Text>
            <Text style={styles.muted}>Take one of the machine, or pick one from your gallery</Text>
          </Pressable>
        ) : move ? null : (
          <View style={[styles.image, styles.imagePlaceholder]}>
            <Text style={styles.muted}>No image</Text>
          </View>
        )}

        <Text style={styles.name}>{exercise.name}</Text>
        <Text style={styles.meta}>
          {[exercise.equipment, exercise.level, exercise.mechanic, exercise.force, exercise.category]
            .filter(Boolean)
            .join(' · ')}
        </Text>

        {isRepdbExercise(exercise.id) ? (
          <Pressable onPress={() => void Linking.openURL(REPDB_URL)} style={{ marginBottom: spacing.md }}>
            <Text style={styles.credit}>{REPDB_CREDIT}</Text>
          </Pressable>
        ) : null}

        <Section title="Primary muscles" body={primary.join(', ') || '—'} />
        <Section title="Secondary muscles" body={secondary.join(', ') || '—'} />

        <Text style={styles.sectionTitle}>Instructions</Text>
        {instructions.length === 0 ? (
          <Text style={styles.muted}>No instructions.</Text>
        ) : (
          instructions.map((step, i) => (
            <View key={i} style={styles.step}>
              <Text style={styles.stepNum}>{i + 1}</Text>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </>
  );
}

function Section({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: spacing.md },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  image: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
  },
  imagePlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: spacing.md },
  addPhoto: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  imageRow: { flexDirection: 'row', gap: spacing.sm },
  imageHalf: { flex: 1, backgroundColor: '#ffffff' },
  credit: { color: colors.textDim, fontSize: 12, textDecorationLine: 'underline' },
  name: { color: colors.text, fontSize: 22, fontWeight: '800', marginBottom: 4 },
  meta: { color: colors.textMuted, marginBottom: spacing.lg },
  sectionTitle: { color: colors.accent, fontWeight: '700', marginBottom: 6, fontSize: 14 },
  body: { color: colors.text, lineHeight: 20 },
  step: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  stepNum: {
    color: colors.bg,
    backgroundColor: colors.accent,
    width: 22,
    height: 22,
    borderRadius: 11,
    textAlign: 'center',
    fontWeight: '800',
    overflow: 'hidden',
    lineHeight: 22,
    fontSize: 12,
  },
  stepText: { color: colors.text, flex: 1, lineHeight: 20 },
  muted: { color: colors.textMuted },
}));
