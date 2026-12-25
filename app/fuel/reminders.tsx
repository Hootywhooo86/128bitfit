import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PixelSpinner } from '@/components/fx/PixelSpinner';
import { ToggleRow } from '@/components/ToggleRow';
import { Card, Label, Note, PixelButton, Screen } from '@/components/ui';
import {
  getMealNudges,
  getWaterReminder,
  saveMealNudges,
  saveWaterReminder,
  testWaterReminder,
} from '@/lib/nudge-notifications';
import {
  DEFAULT_MEAL_NUDGES,
  INTERVAL_CHOICES,
  MAIN_MEALS,
  MAX_MESSAGE,
  describeClock,
  shiftClock,
  waterTimes,
  type MealNudgePrefs,
  type WaterReminderPrefs,
} from '@/lib/nudges';
import { colors, fonts, themedStyles } from '@/lib/theme';

/** Meal nudges and the water reminder. Both off until switched on here. */
export default function RemindersScreen() {
  const [meals, setMeals] = useState<MealNudgePrefs | null>(null);
  const [water, setWater] = useState<WaterReminderPrefs | null>(null);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [tested, setTested] = useState(false);
  // Leaving with the keyboard still up must not lose what was typed.
  const latest = useRef<{ water: WaterReminderPrefs | null; message: string }>({ water: null, message: '' });

  const fail = (e: unknown) => setProblem(e instanceof Error ? e.message : String(e));

  useEffect(() => {
    Promise.all([getMealNudges(), getWaterReminder()])
      .then(([m, w]) => {
        setMeals(m);
        setWater(w);
        setMessage(w.message);
        latest.current = { water: w, message: w.message };
      })
      .catch(fail);
    return () => {
      const { water: w, message: typed } = latest.current;
      if (w && typed.trim() && typed.trim() !== w.message) {
        void saveWaterReminder({ ...w, message: typed.trim() }).catch(() => undefined);
      }
    };
  }, []);

  const changeMeals = (next: MealNudgePrefs) => {
    setMeals(next);
    void saveMealNudges(next).then(setProblem).catch(fail);
  };
  const changeWater = (patch: Partial<WaterReminderPrefs>) => {
    if (!water) return;
    const next = { ...water, message: message.trim() || water.message, ...patch };
    setWater(next);
    setMessage(next.message);
    latest.current = { water: next, message: next.message };
    void saveWaterReminder(next).then(setProblem).catch(fail);
  };

  if (!meals || !water) {
    return (
      <Screen section="Reminders" back>
        {problem ? <Note>{problem}</Note> : <PixelSpinner color={colors.accent} />}
      </Screen>
    );
  }

  const times = waterTimes(water);

  return (
    <Screen section="Reminders" back>
      {problem ? (
        <Card>
          <Text style={s.t}>{problem}</Text>
          <Pressable onPress={() => void Linking.openSettings()}>
            <Text style={s.link}>Open phone settings</Text>
          </Pressable>
        </Card>
      ) : null}

      <Label>WATER, NOT SNACKS</Label>
      <ToggleRow
        name="Water reminder"
        sub={
          water.enabled
            ? `${times.length} a day, ${describeClock(water.start)} to ${describeClock(water.end)}`
            : 'Pops up on your phone and watch at the times you pick'
        }
        value={water.enabled}
        onChange={(enabled) => changeWater({ enabled })}
      />
      {water.enabled ? (
        <Card>
          <Text style={s.l}>WHAT IT SAYS</Text>
          <TextInput
            style={s.input}
            value={message}
            onChangeText={(v) => {
              setMessage(v);
              latest.current.message = v;
            }}
            onEndEditing={() => changeWater({})}
            maxLength={MAX_MESSAGE}
            placeholder="Drink some water. No snacks."
            placeholderTextColor={colors.textDim}
          />
          <TimeRow label="From" value={water.start} onChange={(start) => changeWater({ start })} />
          <TimeRow label="Until" value={water.end} onChange={(end) => changeWater({ end })} />
          <Text style={s.l}>EVERY</Text>
          <View style={s.chips}>
            {INTERVAL_CHOICES.map((m) => (
              <Pressable
                key={m}
                style={[s.chip, water.everyMinutes === m && s.chipOn]}
                onPress={() => changeWater({ everyMinutes: m })}
                accessibilityRole="button"
                accessibilityState={{ selected: water.everyMinutes === m }}
              >
                <Text style={[s.chipT, water.everyMinutes === m && s.chipTOn]}>{m} min</Text>
              </Pressable>
            ))}
          </View>
          <PixelButton
            label="TEST IT"
            onPress={() =>
              void testWaterReminder(message.trim() || water.message)
                .then((p) => {
                  setProblem(p);
                  setTested(p == null);
                })
                .catch(fail)
            }
          />
          <Text style={s.t}>
            {tested
              ? 'Coming in 5 seconds. Lock your phone now: most watches stay quiet while you are using the phone. Nothing on your wrist? Turn on 128BIT FIT under notifications in your watch’s phone app.'
              : 'Sends one in 5 seconds, so you can check it reaches your watch.'}
          </Text>
        </Card>
      ) : null}

      <Label>MEALS</Label>
      <ToggleRow
        name="Meal nudges"
        sub="“Lunch?” with buttons to log your usual or snap a photo. Quiet once that meal is logged, and during a fast."
        value={meals.enabled}
        onChange={(enabled) => changeMeals({ ...meals, enabled })}
      />
      {meals.enabled ? (
        <Card>
          {MAIN_MEALS.map((m) => {
            const at = meals.times[m];
            const set = (v: string | null) => changeMeals({ ...meals, times: { ...meals.times, [m]: v } });
            const name = `${m[0].toUpperCase()}${m.slice(1)}`;
            return (
              <View key={m}>
                {at ? (
                  <TimeRow label={name} value={at} onChange={set} onOff={() => set(null)} />
                ) : (
                  <Pressable style={s.row} onPress={() => set(DEFAULT_MEAL_NUDGES.times[m])}>
                    <Text style={s.name}>{name}</Text>
                    <Text style={s.link}>Off · turn on</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </Card>
      ) : null}
      <Note>
        Swiping one away costs nothing. Meal nudges are planned a week ahead, so they stop if you do not open the app
        for a week.
      </Note>
    </Screen>
  );
}

function TimeRow({
  label,
  value,
  onChange,
  onOff,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  onOff?: () => void;
}) {
  return (
    <View style={s.row}>
      <Text style={s.name}>{label}</Text>
      {onOff ? (
        <Pressable onPress={onOff} hitSlop={10}>
          <Text style={s.link}>Off</Text>
        </Pressable>
      ) : null}
      <Pressable style={s.step} onPress={() => onChange(shiftClock(value, -15))} accessibilityLabel={`${label} 15 minutes earlier`}>
        <Text style={s.stepT}>−</Text>
      </Pressable>
      <Text style={s.time}>{describeClock(value)}</Text>
      <Pressable style={s.step} onPress={() => onChange(shiftClock(value, 15))} accessibilityLabel={`${label} 15 minutes later`}>
        <Text style={s.stepT}>+</Text>
      </Pressable>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    t: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 10, fontFamily: fonts.body },
    l: { fontFamily: fonts.pixel, fontSize: 9, letterSpacing: 1, color: colors.textMuted, marginVertical: 8 },
    link: { color: colors.accent, fontSize: 13, fontFamily: fonts.bodySemi },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      padding: 12,
      fontSize: 15,
      fontFamily: fonts.body,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
    name: { flex: 1, color: colors.text, fontSize: 15, fontFamily: fonts.bodySemi },
    time: { color: colors.text, fontSize: 15, minWidth: 78, textAlign: 'center', fontFamily: fonts.bodySemi },
    step: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
    },
    stepT: { color: colors.text, fontSize: 20, fontFamily: fonts.bodySemi },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
    chip: { borderWidth: 1, borderColor: colors.border, paddingVertical: 9, paddingHorizontal: 12 },
    chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
    chipT: { color: colors.textMuted, fontSize: 13, fontFamily: fonts.bodySemi },
    chipTOn: { color: colors.onAccent },
  })
);
