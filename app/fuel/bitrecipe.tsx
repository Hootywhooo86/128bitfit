import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PixelSpinner } from '@/components/fx/PixelSpinner';
import { Card, Label, Note, Screen } from '@/components/ui';
import { estimateBitrecipe, getBitrecipe, saveBitrecipeFood } from '@/db/bitrecipe-queries';
import { ingredientText, type BitRecipe, type BitrecipeNutrition } from '@/lib/bitrecipe';
import { colors, fonts, radius, spacing, themedStyles } from '@/lib/theme';

type Field = 'calories' | 'protein' | 'carbs' | 'fat';
const FIELDS: { key: Field; label: string }[] = [
  { key: 'calories', label: 'kcal' },
  { key: 'protein', label: 'protein g' },
  { key: 'carbs', label: 'carbs g' },
  { key: 'fat', label: 'fat g' },
];

/**
 * One bitrecipe recipe, on its way into bitfit. Nutrition per serving is
 * bitrecipe's own estimate when it is current, otherwise Gemini's (or typed
 * in). It is always editable here, and always labelled as an estimate.
 */
export default function BitrecipeScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [recipe, setRecipe] = useState<BitRecipe | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<Field, string>>({ calories: '', protein: '', carbs: '', fat: '' });
  const [extra, setExtra] = useState<Pick<BitrecipeNutrition, 'fiber' | 'sugar' | 'sodium'>>({ fiber: null, sugar: null, sodium: null });
  const [from, setFrom] = useState<string | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [saving, setSaving] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const fill = (n: BitrecipeNutrition, label: string) => {
    const f = (v: number | null) => (v == null ? '' : String(Math.round(v * 10) / 10));
    setValues({ calories: f(n.calories), protein: f(n.protein), carbs: f(n.carbs), fat: f(n.fat) });
    setExtra({ fiber: n.fiber, sugar: n.sugar, sodium: n.sodium });
    setFrom(n.note ? `${label}. ${n.note}` : label);
  };

  useEffect(() => {
    getBitrecipe(id ?? '')
      .then((r) => {
        setRecipe(r);
        if (r?.nutrition && !r.nutritionStale) fill(r.nutrition, "bitrecipe's AI estimate");
      })
      .catch((e) => {
        setRecipe(null);
        setError(e instanceof Error ? e.message : String(e));
      });
    return () => abort.current?.abort();
  }, [id]);

  if (recipe === undefined) {
    return (
      <Screen section="bitrecipe" back>
        <PixelSpinner style={{ marginTop: 24 }} />
      </Screen>
    );
  }
  if (recipe === null) {
    return (
      <Screen section="bitrecipe" back>
        <Note>{error ?? 'That recipe is no longer in bitrecipe.'}</Note>
      </Screen>
    );
  }

  const estimate = async () => {
    setEstimating(true);
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await estimateBitrecipe(recipe, ctrl.signal);
      if (res.ok) fill(res.nutrition, `AI estimate by ${res.provider}`);
      else Alert.alert('No estimate', res.message);
    } finally {
      setEstimating(false);
    }
  };

  const parsed = (k: Field) => {
    const v = Number(values[k].replace(',', '.'));
    return values[k].trim() && Number.isFinite(v) && v >= 0 ? v : null;
  };
  const kcal = parsed('calories');

  const save = async () => {
    if (saving || kcal == null || kcal <= 0) return;
    setSaving(true);
    try {
      await saveBitrecipeFood(recipe, {
        calories: kcal,
        protein: parsed('protein'),
        carbs: parsed('carbs'),
        fat: parsed('fat'),
        ...extra,
        note: from,
      });
      router.back();
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen section="bitrecipe" back>
      <Text style={s.title}>{recipe.title}</Text>
      <Text style={s.meta}>
        Makes {recipe.servings} {recipe.servingsLabel}
      </Text>

      <Label>INGREDIENTS</Label>
      <Card>
        {recipe.ingredients.map((i, k) => (
          <Text key={k} style={s.ing}>
            · {ingredientText(i)}
          </Text>
        ))}
      </Card>

      <Label>PER SERVING</Label>
      {recipe.nutritionStale ? (
        <Note>The recipe changed after bitrecipe estimated it, so that estimate is not used.</Note>
      ) : null}
      <View style={s.grid}>
        {FIELDS.map((f) => (
          <View key={f.key} style={s.cell}>
            <TextInput
              style={s.input}
              value={values[f.key]}
              onChangeText={(t) => setValues((v) => ({ ...v, [f.key]: t }))}
              keyboardType="decimal-pad"
              placeholder="?"
              placeholderTextColor={colors.textDim}
            />
            <Text style={s.cellL}>{f.label}</Text>
          </View>
        ))}
      </View>
      {from ? <Note>{from}. An estimate, not a measurement; correct anything you know better.</Note> : null}

      <Pressable style={[s.secondary, estimating && s.dim]} onPress={() => void estimate()} disabled={estimating}>
        {estimating ? <PixelSpinner /> : <Text style={s.secondaryT}>{from ? 'ESTIMATE AGAIN (GEMINI)' : 'ESTIMATE (GEMINI)'}</Text>}
      </Pressable>
      <Pressable style={[s.primary, (saving || kcal == null || kcal <= 0) && s.dim]} onPress={() => void save()} disabled={saving || kcal == null || kcal <= 0}>
        <Text style={s.primaryT}>{saving ? 'SAVING…' : 'SAVE TO MY RECIPES'}</Text>
      </Pressable>
      {kcal == null ? <Note>Calories are needed to save it. Estimate them or type them in.</Note> : null}
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    title: { color: colors.text, fontFamily: fonts.bodyBold, fontSize: 22 },
    meta: { color: colors.textMuted, fontFamily: fonts.body, marginTop: 4, marginBottom: spacing.md },
    ing: { color: colors.text, fontFamily: fonts.body, fontSize: 14, lineHeight: 21 },
    grid: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
    cell: { flex: 1, alignItems: 'center', gap: 4 },
    input: {
      alignSelf: 'stretch',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      color: colors.text,
      textAlign: 'center',
      paddingVertical: 10,
      fontFamily: fonts.bodyBold,
      fontSize: 16,
    },
    cellL: { color: colors.textDim, fontFamily: fonts.pixel, fontSize: 7, letterSpacing: 1 },
    primary: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', marginTop: spacing.sm },
    primaryT: { fontFamily: fonts.pixel, fontSize: 11, letterSpacing: 1.5, color: colors.onAccent },
    secondary: { borderWidth: 1, borderColor: colors.accent, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center', marginTop: spacing.sm },
    secondaryT: { fontFamily: fonts.pixel, fontSize: 10, letterSpacing: 1, color: colors.accent },
    dim: { opacity: 0.5 },
  })
);
