import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PixelSpinner } from '@/components/fx/PixelSpinner';
import { Card, Label, Note, Screen } from '@/components/ui';
import { listFoodLogsForDay } from '@/db/food-queries';
import { saveMeal } from '@/db/saved-meal-queries';
import { MEAL_TYPES, type MealType } from '@/db/schema';
import { parseDayKey } from '@/lib/fuel-day';
import { formatKcal } from '@/lib/nutrition';
import { itemFromLog, MAX_MEAL_NAME, mealTotals, type SavedMealItem } from '@/lib/saved-meals';
import { colors, fonts, radius, spacing, themedStyles } from '@/lib/theme';

const LABEL: Record<MealType, string> = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snack' };

/** Fuel → a meal's ★ Save meal: keep what was logged so it can be logged again in one tap. */
export default function SaveMealScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ meal?: string; day?: string }>();
  const meal = (MEAL_TYPES as readonly string[]).includes(params.meal ?? '') ? (params.meal as MealType) : 'breakfast';
  const [items, setItems] = useState<SavedMealItem[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [name, setName] = useState(`My ${LABEL[meal]}`);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void listFoodLogsForDay(parseDayKey(params.day) ?? new Date()).then((logs) => {
      const list = logs.filter((l) => l.mealType === meal).map(itemFromLog);
      setItems(list);
      setChosen(new Set(list.map((i) => i.key)));
    });
  }, [meal, params.day]);

  const picked = (items ?? []).filter((i) => chosen.has(i.key));
  const totals = mealTotals(picked);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveMeal(name, picked);
      router.back();
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (!items) {
    return (
      <Screen section="Save meal" back>
        <PixelSpinner style={{ marginTop: 24 }} />
      </Screen>
    );
  }

  return (
    <Screen section="Save meal" back>
      <Label>NAME</Label>
      <TextInput
        style={s.input}
        value={name}
        onChangeText={setName}
        maxLength={MAX_MEAL_NAME}
        placeholder="My usual breakfast"
        placeholderTextColor={colors.textDim}
      />
      <Label>FOODS</Label>
      {items.length === 0 ? <Note>Nothing logged in this meal yet, so there is nothing to save.</Note> : null}
      {items.map((i) => {
        const on = chosen.has(i.key);
        return (
          <Pressable
            key={i.key}
            onPress={() => {
              const next = new Set(chosen);
              if (on) next.delete(i.key);
              else next.add(i.key);
              setChosen(next);
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
          >
            <Card style={StyleSheet.flatten([s.row, !on && s.off])}>
              <Text style={s.check}>{on ? '■' : '□'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{i.name}</Text>
                <Text style={s.meta}>
                  {Math.round(i.servings * 100) / 100}× · {formatKcal(i.calories)} kcal
                </Text>
              </View>
            </Card>
          </Pressable>
        );
      })}
      {picked.length > 0 ? (
        <Note>
          {picked.length} food{picked.length === 1 ? '' : 's'} · {formatKcal(totals.calories)} kcal
        </Note>
      ) : null}
      <Pressable style={[s.btn, (saving || picked.length === 0) && s.dim]} disabled={saving || picked.length === 0} onPress={() => void save()}>
        <Text style={s.btnT}>{saving ? 'SAVING…' : 'SAVE MEAL'}</Text>
      </Pressable>
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      color: colors.text,
      paddingHorizontal: spacing.md,
      paddingVertical: 12,
      fontFamily: fonts.body,
      fontSize: 16,
      marginBottom: spacing.md,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    off: { opacity: 0.45 },
    check: { color: colors.accent, fontSize: 18 },
    name: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 15 },
    meta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 12.5, marginTop: 2 },
    btn: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', marginTop: spacing.md },
    btnT: { fontFamily: fonts.pixel, fontSize: 11, letterSpacing: 1.5, color: colors.onAccent },
    dim: { opacity: 0.5 },
  })
);
