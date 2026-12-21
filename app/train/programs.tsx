import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, CardHead, Label, Note, Screen } from '@/components/ui';
import { useDb } from '@/db/DatabaseProvider';
import { applyProgram, exerciseNames, getProgram, setTrainingMax, stopProgram } from '@/db/program-queries';
import { getAppSettings } from '@/db/settings-queries';
import { getLastPerformance } from '@/db/workout-queries';
import {
  PROGRAMS,
  estimateTrainingMax,
  programById,
  programHeadline,
  programWeek,
  trainingMaxFor,
  waveLifts,
  type ProgramState,
  type ProgramTemplate,
} from '@/lib/programs';
import { WEEKDAYS } from '@/lib/schedule';
import { colors, fonts, radius, spacing, themedStyles } from '@/lib/theme';

const DELOAD_CHOICES = [4, 5, 6];

/** Train → Programs: pick a ready-made week, it becomes routines on the schedule. */
export default function ProgramsScreen() {
  const { ready } = useDb();
  const router = useRouter();
  const [current, setCurrent] = useState<ProgramState | null>(null);
  const [unit, setUnit] = useState('lb');
  const [picked, setPicked] = useState<ProgramTemplate | null>(null);
  const [deloadEvery, setDeloadEvery] = useState(4);
  const [tm, setTm] = useState<Record<string, string>>({});
  const [tmNote, setTmNote] = useState<Record<string, string>>({});
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);

  const load = useCallback(async () => {
    if (!ready) return;
    const [p, settings] = await Promise.all([getProgram(), getAppSettings()]);
    setCurrent(p);
    setUnit(settings.units);
    const ids = [...new Set(PROGRAMS.flatMap((t) => t.days.flatMap((d) => d.exercises.map((e) => e.exerciseId))))];
    setNames(await exerciseNames(ids));
  }, [ready]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const pick = async (t: ProgramTemplate) => {
    setPicked(t);
    setDeloadEvery(t.deloadEvery);
    const next: Record<string, string> = {};
    const notes: Record<string, string> = {};
    for (const id of waveLifts(t)) {
      const last = await getLastPerformance(id);
      const est = last ? estimateTrainingMax([last], null) : null;
      if (est && est.unit === unit) {
        next[id] = String(est.weight);
        notes[id] = 'Estimated from your last session (90% of your estimated max). Check it.';
      } else if (est) {
        notes[id] = `Your last session was logged in ${est.unit}, so it can't be used here. Enter a training max in ${unit}.`;
      } else {
        notes[id] = 'No history to estimate from. Use about 90% of a weight you could lift once.';
      }
    }
    setTm(next);
    setTmNote(notes);
  };

  const onApply = () => {
    if (!picked || busy) return;
    const lifts = waveLifts(picked);
    const trainingMax: NonNullable<ProgramState['trainingMax']> = {};
    for (const id of lifts) {
      const n = Number((tm[id] ?? '').replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0) {
        Alert.alert('Training max needed', `Enter a training max for ${names.get(id) ?? id}.`);
        return;
      }
      trainingMax[id] = { weight: n, unit };
    }
    Alert.alert(
      `Start ${picked.name}?`,
      'This adds its routines and replaces your weekly schedule. Your existing routines and history stay.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start',
          onPress: async () => {
            setBusy(true);
            try {
              await applyProgram(picked.id, { deloadEvery, trainingMax });
              setPicked(null);
              await load();
              router.push('/train/schedule');
            } catch (e) {
              Alert.alert('Could not start the programme', e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const onStop = () => {
    Alert.alert('Stop this programme?', 'Its routines and your schedule stay; deload weeks and waves stop.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: async () => {
          try {
            await stopProgram();
            await load();
          } catch (e) {
            Alert.alert('Could not stop the programme', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  const currentT = current ? programById(current.templateId) : null;
  const week = current ? programWeek(current, new Date()) : null;

  return (
    <Screen section="Programs" back>
      {current && currentT && week ? (
        <>
          <Label>CURRENT</Label>
          <Card>
            <CardHead title={currentT.name.toUpperCase()} note={programHeadline(currentT, week)} />
            <Text style={s.body}>
              {week.deload
                ? 'Deload week: same movements, lighter weights, and fewer sets if you like. Suggestions in your workouts say what.'
                : `Deload every ${current.deloadEvery} weeks — next in week ${week.week + (current.deloadEvery - week.weekInCycle)}.`}
            </Text>
            {waveLifts(currentT).map((id) => {
              const base = current.trainingMax?.[id];
              return (
                <View key={id} style={s.tmRow}>
                  <Text style={s.tmName}>{names.get(id) ?? id}</Text>
                  <Text style={base ? s.tmVal : s.tmDash}>
                    {base ? `TM ${trainingMaxFor(base, id, week.cycle)} ${base.unit}` : 'no training max'}
                  </Text>
                  {editing?.id === id ? (
                    <>
                      <TextInput
                        style={[s.input, s.tmInput]}
                        value={editing.value}
                        onChangeText={(v) => setEditing({ id, value: v })}
                        keyboardType="decimal-pad"
                        autoFocus
                      />
                      <Pressable
                        hitSlop={6}
                        onPress={async () => {
                          const n = Number(editing.value.replace(',', '.'));
                          if (!Number.isFinite(n) || n <= 0) {
                            Alert.alert('Training max', 'Enter a positive number.');
                            return;
                          }
                          try {
                            // What you see is what you edit: the number is this cycle's
                            // training max, in the unit it was set in.
                            await setTrainingMax(id, n, base?.unit ?? unit, week.cycle);
                            setEditing(null);
                            await load();
                          } catch (e) {
                            Alert.alert('Training max', e instanceof Error ? e.message : String(e));
                          }
                        }}
                      >
                        <Text style={s.link}>SAVE</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Pressable hitSlop={6} onPress={() => setEditing({ id, value: base ? String(trainingMaxFor(base, id, week.cycle)) : '' })}>
                      <Text style={s.link}>EDIT</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
            <Pressable style={s.stop} onPress={onStop}>
              <Text style={s.stopText}>Stop programme</Text>
            </Pressable>
          </Card>
        </>
      ) : null}

      <Label>{current ? 'SWITCH TO' : 'PICK A PROGRAMME'}</Label>
      {PROGRAMS.map((t) => {
        const open = picked?.id === t.id;
        return (
          <Card key={t.id} onPress={open ? undefined : () => void pick(t)}>
            <CardHead title={t.name.toUpperCase()} note={`${t.days.length} days/week`} />
            <Text style={s.body}>{t.blurb}</Text>
            <Text style={s.days}>
              {t.days.map((d) => `${WEEKDAYS[d.weekday]} ${d.name}`).join(' · ')}
            </Text>
            {open ? (
              <View style={{ marginTop: spacing.md }}>
                {t.days
                  .filter((d, i) => t.days.findIndex((x) => x.name === d.name) === i)
                  .map((d) => (
                    <View key={d.name} style={{ marginBottom: spacing.sm }}>
                      <Text style={s.dayName}>{d.name}</Text>
                      {d.exercises.map((e) => (
                        <Text key={e.exerciseId} style={s.ex}>
                          {names.get(e.exerciseId) ?? e.exerciseId} — {e.wave ? '5/3/1 wave' : `${e.sets}×${e.reps}`}
                        </Text>
                      ))}
                    </View>
                  ))}
                {t.fixedDeload ? (
                  <Text style={s.body}>Deload: week 4 of every cycle, as the programme sets it.</Text>
                ) : (
                  <>
                    <Text style={s.label}>Deload every</Text>
                    <View style={s.chips}>
                      {DELOAD_CHOICES.map((n) => (
                        <Pressable key={n} style={[s.chip, deloadEvery === n && s.chipOn]} onPress={() => setDeloadEvery(n)}>
                          <Text style={[s.chipText, deloadEvery === n && s.chipTextOn]}>{n} weeks</Text>
                        </Pressable>
                      ))}
                    </View>
                  </>
                )}
                {waveLifts(t).map((id) => (
                  <View key={id}>
                    <Text style={s.label}>
                      {names.get(id) ?? id} training max ({unit})
                    </Text>
                    <TextInput
                      style={s.input}
                      value={tm[id] ?? ''}
                      onChangeText={(v) => setTm((m) => ({ ...m, [id]: v }))}
                      keyboardType="decimal-pad"
                      placeholder="—"
                      placeholderTextColor={colors.textMuted}
                    />
                    {tmNote[id] ? <Text style={s.small}>{tmNote[id]}</Text> : null}
                  </View>
                ))}
                <Pressable style={[s.go, busy && { opacity: 0.6 }]} onPress={onApply}>
                  <Text style={s.goText}>{busy ? 'Starting…' : 'Start this programme'}</Text>
                </Pressable>
                <Pressable style={s.cancel} onPress={() => setPicked(null)}>
                  <Text style={s.link}>Cancel</Text>
                </Pressable>
              </View>
            ) : null}
          </Card>
        );
      })}
      <Note>
        A programme is routines on your schedule plus a plan for the weights. Last session’s numbers still pre-fill
        every set; the line under each exercise says what the programme suggests, and USE fills it in.
      </Note>
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    body: { color: colors.textMuted, lineHeight: 19, fontSize: 13 },
    days: { color: colors.text, fontSize: 12, marginTop: spacing.sm },
    dayName: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 13 },
    ex: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    label: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: spacing.md, marginBottom: 6 },
    small: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
    chips: { flexDirection: 'row', gap: spacing.sm },
    chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 12 },
    chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
    chipText: { color: colors.text, fontSize: 13 },
    chipTextOn: { color: colors.chipActiveText, fontWeight: '800' },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: spacing.md,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 16,
    },
    go: { marginTop: spacing.md, backgroundColor: colors.accent, paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    goText: { color: colors.chipActiveText, fontWeight: '900' },
    cancel: { alignItems: 'center', paddingVertical: spacing.sm },
    link: { color: colors.accent, fontWeight: '800', fontSize: 12 },
    tmRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
    tmName: { flex: 1, color: colors.text, fontSize: 13 },
    tmVal: { color: colors.text, fontWeight: '800', fontSize: 13 },
    tmDash: { color: colors.textMuted, fontSize: 13 },
    tmInput: { width: 80, paddingVertical: 6 },
    stop: { marginTop: spacing.md, alignItems: 'center', paddingVertical: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
    stopText: { color: colors.text, fontWeight: '700' },
  })
);
