import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { PixelSpinner } from '@/components/fx/PixelSpinner';
import { MealSlot } from '@/components/MealSlot';
import { Card, Label, Note, Screen } from '@/components/ui';
import { deleteSavedMeal, getSavedMeal, logSavedMeal } from '@/db/saved-meal-queries';
import { MEAL_TYPES, type MealType } from '@/db/schema';
import { parseDayKey } from '@/lib/fuel-day';
import { mealTimestamp, type MealDay } from '@/lib/meal-time';
import { defaultMealTypeForHour, formatKcal } from '@/lib/nutrition';
import { mealTotals, scaleItem, type SavedMeal } from '@/lib/saved-meals';
import { colors, fonts, radius, spacing, themedStyles } from '@/lib/theme';

const FACTORS = [0.5, 1, 1.5, 2];

/** Add food → My meals → one meal: untick anything not eaten today, pick the amount, log it all. */
export default function SavedMealScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; meal?: string; day?: string }>();
  const [meal, setMeal] = useState<SavedMeal | null | undefined>(undefined);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [factor, setFactor] = useState(1);
  const [mealType, setMealType] = useState<MealType>(
    (MEAL_TYPES as readonly string[]).includes(params.meal ?? '')
      ? (params.meal as MealType)
      : defaultMealTypeForHour(new Date().getHours())
  );
  const [day, setDay] = useState<MealDay>(() => parseDayKey(params.day) ?? 'today');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getSavedMeal(params.id ?? '').then((m) => {
      setMeal(m);
      if (m) setChosen(new Set(m.items.map((i) => i.key)));
    });
  }, [params.id]);

  if (meal === undefined) {
    return (
      <Screen section="Meal" back>
        <PixelSpinner style={{ marginTop: 24 }} />
      </Screen>
    );
  }
  if (meal === null) {
    return (
      <Screen section="Meal" back>
        <Note>That saved meal is gone. It may have been deleted.</Note>
      </Screen>
    );
  }

  const picked = meal.items.filter((i) => chosen.has(i.key)).map((i) => scaleItem(i, factor));
  const totals = mealTotals(picked);

  const log = async () => {
    if (busy || picked.length === 0) return;
    setBusy(true);
    try {
      await logSavedMeal(meal, { itemKeys: chosen, factor, mealType, loggedAt: mealTimestamp(mealType, day) });
      router.back();
    } catch (e) {
      Alert.alert('Not logged', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    Alert.alert(`Delete “${meal.name}”?`, 'Your logged days are not changed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void deleteSavedMeal(meal.id).then(() => router.back()),
      },
    ]);

  return (
    <Screen section={meal.name} back>
      <Label>FOODS</Label>
      {meal.items.map((raw) => {
        const on = chosen.has(raw.key);
        const i = scaleItem(raw, factor);
        return (
          <Pressable
            key={raw.key}
            onPress={() => {
              const next = new Set(chosen);
              if (on) next.delete(raw.key);
              else next.add(raw.key);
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

      <Label>AMOUNT</Label>
      <View style={s.chips}>
        {FACTORS.map((f) => (
          <Pressable key={f} style={[s.chip, factor === f && s.chipOn]} onPress={() => setFactor(f)}>
            <Text style={[s.chipT, factor === f && s.chipTOn]}>{f}×</Text>
          </Pressable>
        ))}
      </View>

      <Label>WHEN</Label>
      <MealSlot mealType={mealType} onChangeMeal={setMealType} day={day} onChangeDay={setDay} />

      <Text style={s.total}>
        {formatKcal(totals.calories)} kcal
        {totals.protein != null ? ` · P ${Math.round(totals.protein)}${totals.partial ? '+' : ''} g` : ''}
      </Text>

      <Pressable style={[s.btn, (busy || picked.length === 0) && s.dim]} disabled={busy || picked.length === 0} onPress={() => void log()}>
        <Text style={s.btnT}>{busy ? 'LOGGING…' : `LOG ${picked.length} FOOD${picked.length === 1 ? '' : 'S'}`}</Text>
      </Pressable>
      <Pressable style={s.del} onPress={remove}>
        <Text style={s.delT}>Delete this saved meal</Text>
      </Pressable>
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    off: { opacity: 0.45 },
    check: { color: colors.accent, fontSize: 18 },
    name: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 15 },
    meta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 12.5, marginTop: 2 },
    chips: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
    chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: colors.surface },
    chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
    chipT: { fontFamily: fonts.pixel, fontSize: 10, color: colors.textMuted },
    chipTOn: { color: colors.onAccent },
    total: { color: colors.accent, fontFamily: fonts.bodyBold, fontSize: 22, marginTop: spacing.md },
    btn: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', marginTop: spacing.md },
    btnT: { fontFamily: fonts.pixel, fontSize: 11, letterSpacing: 1.5, color: colors.onAccent },
    dim: { opacity: 0.5 },
    del: { alignItems: 'center', paddingVertical: spacing.lg },
    delT: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
  })
);
