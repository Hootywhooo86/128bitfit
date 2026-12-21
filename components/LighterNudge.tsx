import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { markLightSession } from '@/db/program-queries';
import { startRoutineWorkout } from '@/db/workout-queries';
import { useReadiness } from '@/lib/health/use-readiness';
import { GRADE_LABEL } from '@/lib/readiness';
import { colors, fonts, radius, spacing, themedStyles } from '@/lib/theme';

/**
 * When today's readiness estimate is poor, offer a lighter version of the
 * planned session. Only offers: "Train as planned" is one tap and nothing
 * changes. Shows nothing without a readiness score — no score, no nudge.
 */
export function LighterNudge({ routineId }: { routineId: string }) {
  const router = useRouter();
  const { state } = useReadiness(null);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (dismissed || state.status !== 'ready' || state.readiness.status !== 'scored') return null;
  const { grade, reasons } = state.readiness;
  if (grade !== 'bad' && grade !== 'poor') return null;

  const goLighter = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const id = await startRoutineWorkout(routineId);
      await markLightSession(id);
      router.push({ pathname: '/train/active', params: { id } });
    } catch (e) {
      Alert.alert('Could not start', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.box}>
      <Text style={s.head}>READINESS: {GRADE_LABEL[grade].toUpperCase()}</Text>
      <Text style={s.body}>
        {reasons[0] ? `${reasons[0]} ` : ''}Want a lighter session? Same exercises at about 90% of last time’s weight,
        and skip a set or two if you like. Your call — it’s an estimate.
      </Text>
      <View style={s.row}>
        <Pressable style={[s.btn, s.primary, busy && { opacity: 0.6 }]} onPress={() => void goLighter()}>
          <Text style={s.primaryText}>{busy ? 'Starting…' : 'Go lighter'}</Text>
        </Pressable>
        <Pressable style={s.btn} onPress={() => setDismissed(true)}>
          <Text style={s.btnText}>Train as planned</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    box: {
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
      marginTop: spacing.sm,
    },
    head: { fontFamily: fonts.pixel, fontSize: 10, color: colors.text },
    body: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 6 },
    row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    btn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
    btnText: { color: colors.text, fontWeight: '700' },
    primary: { backgroundColor: colors.accent, borderColor: colors.accent },
    primaryText: { color: colors.chipActiveText, fontWeight: '900' },
  })
);
