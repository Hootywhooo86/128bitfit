import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { PixelSpinner } from '@/components/fx/PixelSpinner';
import { Card, CardHead, Label, MenuRow, Note, Screen } from '@/components/ui';
import {
  addToBitrecipeGrocery,
  fetchBitrecipes,
  fetchMealPlan,
  importedBitrecipeFood,
  importedBitrecipeIds,
  servingNutrition,
} from '@/db/bitrecipe-queries';
import { getDailyGoals, logFoodFromCatalog } from '@/db/food-queries';
import type { BitRecipe } from '@/lib/bitrecipe';
import {
  localDayKey,
  planVsTargets,
  planVsTargetsLine,
  weekKeys,
  type PlanDays,
  type ServingNutrition,
} from '@/lib/meal-plan';
import { defaultMealTypeForHour } from '@/lib/nutrition';
import { colors, fonts, spacing, themedStyles } from '@/lib/theme';

type Loaded = {
  plan: PlanDays;
  recipes: Map<string, BitRecipe>;
  nutrition: Map<string, ServingNutrition>;
  imported: Set<string>;
  kcalTarget: number;
  proteinTarget: number;
};

const DOW = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

/**
 * bitrecipe's meal plan on the Fuel side: tonight, the week, how the plan
 * sits against your targets, and the week's recipes onto bitrecipe's
 * grocery list. Read live from the 128bit account; needs a connection.
 */
export default function MealPlanScreen() {
  const router = useRouter();
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'error'; message: string } | ({ status: 'ready' } & Loaded)
  >({ status: 'loading' });
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const [plan, list, goals] = await Promise.all([fetchMealPlan(), fetchBitrecipes(), getDailyGoals()]);
      const [nutrition, imported] = await Promise.all([servingNutrition(list), importedBitrecipeIds()]);
      setState({
        status: 'ready',
        plan,
        recipes: new Map(list.map((r) => [r.id, r])),
        nutrition,
        imported,
        kcalTarget: goals.calorieTarget,
        proteinTarget: goals.proteinTarget,
      });
    } catch (e) {
      setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const logOne = async (r: BitRecipe) => {
    if (busy) return;
    setBusy(r.id);
    try {
      const food = await importedBitrecipeFood(r.id);
      if (!food) {
        // Not in bitfit yet: bring it in first, so what's logged has numbers.
        router.push({ pathname: '/fuel/bitrecipe', params: { id: r.id } });
        return;
      }
      await logFoodFromCatalog(food, { servings: 1, mealType: defaultMealTypeForHour(new Date().getHours()) });
      Alert.alert('Logged', `1 serving of ${r.title}.`);
    } catch (e) {
      Alert.alert('That did not log', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const toGrocery = async (week: string[], loaded: Loaded) => {
    if (busy) return;
    const recipes = week.flatMap((d) => loaded.plan[d] ?? []).map((id) => loaded.recipes.get(id)).filter((r): r is BitRecipe => !!r);
    if (recipes.length === 0) return;
    setBusy('grocery');
    try {
      const n = await addToBitrecipeGrocery(recipes);
      Alert.alert(
        'Grocery list',
        n === 0
          ? 'Every planned recipe is already on your bitrecipe list.'
          : `Added ${n} recipe${n === 1 ? '' : 's'} to your bitrecipe grocery list. bitrecipe works out what to buy and skips your pantry.`
      );
    } catch (e) {
      Alert.alert('Not added', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (state.status === 'loading') {
    return (
      <Screen section="Meal plan" back>
        <PixelSpinner color={colors.accent} style={{ marginTop: 24 }} />
      </Screen>
    );
  }

  if (state.status === 'error') {
    return (
      <Screen section="Meal plan" back>
        <Note>{state.message}</Note>
        {/sign in/i.test(state.message) ? (
          <MenuRow icon="⇄" name="Sign in to your 128bit account" sub="Settings → 128bit family" onPress={() => router.push('/settings/family')} />
        ) : (
          <MenuRow icon="↻" name="Try again" sub="The meal plan is read from bitrecipe online" onPress={() => void load()} />
        )}
      </Screen>
    );
  }

  const today = localDayKey(new Date());
  const week = weekKeys(new Date());
  const tonight = (state.plan[today] ?? []).map((id) => state.recipes.get(id)).filter((r): r is BitRecipe => !!r);
  const weekCount = week.reduce((n, d) => n + (state.plan[d] ?? []).filter((id) => state.recipes.has(id)).length, 0);
  const vs = planVsTargets({ ...state, week });

  const RecipeRow = ({ r }: { r: BitRecipe }) => {
    const n = state.nutrition.get(r.id);
    return (
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{r.title}</Text>
          <Text style={s.meta}>
            {n ? `${Math.round(n.calories)} kcal${n.protein != null ? ` · ${Math.round(n.protein)} g protein` : ''} a serving` : 'No nutrition yet'}
          </Text>
        </View>
        <Pressable style={s.log} onPress={() => void logOne(r)} hitSlop={6}>
          <Text style={s.logText}>{busy === r.id ? '…' : state.imported.has(r.id) ? 'LOG' : 'BRING IN'}</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <Screen section="Meal plan" back onRefresh={() => void load()}>
      <Label>TONIGHT</Label>
      {tonight.length ? (
        <Card>{tonight.map((r) => <RecipeRow key={r.id} r={r} />)}</Card>
      ) : (
        <Note>Nothing planned for today. Plan meals in bitrecipe (📅) and they show here.</Note>
      )}

      <Label>THIS WEEK</Label>
      {weekCount === 0 ? (
        <Note>Nothing planned this week in bitrecipe.</Note>
      ) : (
        <Card>
          {week.map((d, i) => {
            const list = (state.plan[d] ?? []).map((id) => state.recipes.get(id)).filter((r): r is BitRecipe => !!r);
            return (
              <View key={d} style={s.day}>
                <Text style={[s.dow, d === today && s.dowToday]}>{DOW[i]}</Text>
                <Text style={[s.dayList, list.length === 0 && s.dim]} numberOfLines={2}>
                  {list.length ? list.map((r) => r.title).join(' · ') : '—'}
                </Text>
              </View>
            );
          })}
        </Card>
      )}

      {weekCount > 0 ? (
        <>
          <Card>
            <CardHead title="PLAN VS TARGETS" />
            <Text style={s.body}>{planVsTargetsLine(vs)}</Text>
          </Card>
          <MenuRow
            icon="⊕"
            name={busy === 'grocery' ? 'Adding…' : "Add this week's recipes to my grocery list"}
            sub="Writes to bitrecipe's list on your 128bit account; bitrecipe skips what's in your pantry"
            onPress={() => void toGrocery(week, state)}
          />
        </>
      ) : null}
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8 },
    name: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 14 },
    meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    log: { borderWidth: 1, borderColor: colors.accent, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
    logText: { color: colors.accent, fontFamily: fonts.pixel, fontSize: 9 },
    day: { flexDirection: 'row', gap: 12, paddingVertical: 8, alignItems: 'center' },
    dow: { fontFamily: fonts.pixel, fontSize: 9, width: 34, color: colors.textDim },
    dowToday: { color: colors.accent },
    dayList: { flex: 1, color: colors.text, fontSize: 13 },
    dim: { color: colors.textDim },
    body: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  })
);
