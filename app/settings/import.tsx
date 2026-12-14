import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Label, MenuRow, Note, Screen } from '@/components/ui';
import { importExtras, type ExtrasOutcome } from '@/db/import-extras';
import { importSets, type ImportOutcome } from '@/db/import-sets';
import { importFoodLogs, type FoodImportOutcome } from '@/db/import-food';
import { looksLikeFoodDiary, parseFoodDiary, type FoodDiaryReport } from '@/lib/import/food-diary';
import type { OpenGymReport } from '@/lib/import/opengym';
import { parseImport, type ImportExtras, type ImportReport } from '@/lib/import/parse';
import { colors, fonts, radius, spacing, themedStyles } from '@/lib/theme';
import { PixelSpinner } from '@/components/fx/PixelSpinner';

/**
 * Import a training history from another app.
 *
 * Two steps on purpose: read the file and show what was found, then write. A
 * history import is not reversible from inside the app, so the user sees the
 * count and every unreadable row before anything touches the database.
 */
export default function ImportScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<
    (ImportReport & { filename: string; openGym?: OpenGymReport }) | null
  >(null);
  const [done, setDone] = useState<ImportOutcome | null>(null);
  const [doneExtras, setDoneExtras] = useState<ExtrasOutcome | null>(null);
  const [food, setFood] = useState<(FoodDiaryReport & { filename: string }) | null>(null);
  const [doneFood, setDoneFood] = useState<FoodImportOutcome | null>(null);
  /** For sets whose file did not say kg or lb (Strong's plain "Weight"). */
  const [unitFix, setUnitFix] = useState<'lb' | 'kg'>('lb');

  const choose = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setReport(null);
    setDone(null);
    setDoneExtras(null);
    setFood(null);
    setDoneFood(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const text = new File(asset.uri).textSync();
      if (looksLikeFoodDiary(text)) {
        const diary = parseFoodDiary(text);
        if ('error' in diary) setError(diary.error);
        else setFood({ ...diary, filename: asset.name ?? 'file' });
        return;
      }
      const parsed = parseImport(asset.name ?? '', text);
      if ('error' in parsed) {
        setError(parsed.error);
        return;
      }
      setReport({ ...parsed, filename: asset.name ?? 'file' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file.');
    } finally {
      setBusy(false);
    }
  };

  const commit = async () => {
    if (!report || busy) return;
    setBusy(true);
    try {
      // A file that never said kg or lb gets the unit chosen on screen,
      // not an assumption made in silence.
      setDone(await importSets(report.sets.map((x) => (x.weight != null && x.weightUnit == null ? { ...x, weightUnit: unitFix } : x))));
      // Routines, custom exercises and weigh-ins, when the file had them.
      // After the sets, so a routine links to an exercise the history has
      // already created rather than making a second row for the same name.
      if (report.extras) setDoneExtras(await importExtras(report.extras));
      setReport(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The import failed.');
    } finally {
      setBusy(false);
    }
  };

  const commitFood = async () => {
    if (!food || busy) return;
    setBusy(true);
    try {
      setDoneFood(await importFoodLogs(food.logs, food.format === 'cronometer' ? 'Cronometer' : 'MyFitnessPal'));
      setFood(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The import failed.');
    } finally {
      setBusy(false);
    }
  };
  const unitless = report ? report.sets.filter((x) => x.weight != null && x.weightUnit == null).length : 0;

  return (
    <Screen section="Import" back>
      <Label>IMPORT A HISTORY</Label>
      <Note>
        Bring your training or food diary across from another app. Sets are matched to the exercise
        library by name; anything unmatched is kept under the name the file used, so nothing is lost.
      </Note>

      <View style={{ height: spacing.md }} />
      <MenuRow
        icon="▤"
        name="Hevy export (CSV)"
        sub="Hevy → Settings → Export data"
        onPress={() => void choose()}
      />
      <MenuRow
        icon="▥"
        name="Strong export (CSV)"
        sub="Strong → Settings → Export data"
        onPress={() => void choose()}
      />
      <MenuRow icon="▦" name="Any CSV of sets" sub="Needs a date and an exercise column" onPress={() => void choose()} />
      <MenuRow
        icon="◍"
        name="Cronometer food diary"
        sub="Export Data → Food & Recipe Entries (servings.csv)"
        onPress={() => void choose()}
      />
      <MenuRow
        icon="◎"
        name="MyFitnessPal food diary"
        sub="Export data → Nutrition Summary (meal totals per day)"
        onPress={() => void choose()}
      />
      <MenuRow
        icon="⌗"
        name="JSON export"
        sub="openGym backup — history, routines, custom exercises and weigh-ins"
        onPress={() => void choose()}
      />

      {busy ? (
        <View style={s.center}>
          <PixelSpinner color={colors.accent} />
        </View>
      ) : null}

      {error ? (
        <Card>
          <Text style={s.err}>{error}</Text>
        </Card>
      ) : null}

      {report ? (
        <>
          <Label>FOUND</Label>
          <Card>
            <Text style={s.big}>{report.sets.length}</Text>
            <Text style={s.sub}>
              sets in {report.filename} ({report.format})
            </Text>
            <Text style={s.sub}>
              {new Set(report.sets.map((x) => x.exerciseName)).size} exercises ·{' '}
              {new Set(report.sets.map((x) => x.date)).size} days
            </Text>

            {report.extras ? <ExtrasFound extras={report.extras} og={report.openGym} /> : null}

            {report.openGym && report.openGym.unnamedIds.length > 0 ? (
              <View style={s.skipped}>
                <Text style={s.skippedH}>
                  {report.openGym.unnamedIds.length} exercises come in numbered
                </Text>
                <Text style={s.skippedL}>
                  openGym&apos;s backup stores its built-in exercises by id and does not include
                  their names, so they import as &quot;openGym 0218&quot; and so on. Every set,
                  date, weight and rep is kept — rename them in the library when you spot them.
                </Text>
                <Text style={s.skippedL}>
                  {report.openGym.namedCount} of your own custom exercises keep their names.
                </Text>
              </View>
            ) : null}

            {report.skipped.length > 0 ? (
              <View style={s.skipped}>
                <Text style={s.skippedH}>
                  {report.skipped.length} row{report.skipped.length === 1 ? '' : 's'} could not be
                  read
                </Text>
                {report.skipped.slice(0, 8).map((sk) => (
                  <Text key={sk.row} style={s.skippedL}>
                    line {sk.row}: {sk.reason}
                  </Text>
                ))}
                {report.skipped.length > 8 ? (
                  <Text style={s.skippedL}>…and {report.skipped.length - 8} more</Text>
                ) : null}
              </View>
            ) : null}
          </Card>

          {unitless > 0 ? (
            <Card>
              <Text style={s.sub}>
                {unitless} sets don&apos;t say kg or lb. What did you lift in?
              </Text>
              <View style={s.units}>
                {(['lb', 'kg'] as const).map((u) => (
                  <Pressable key={u} style={[s.unit, unitFix === u && s.unitOn]} onPress={() => setUnitFix(u)}>
                    <Text style={[s.unitT, unitFix === u && s.unitTOn]}>{u.toUpperCase()}</Text>
                  </Pressable>
                ))}
              </View>
            </Card>
          ) : null}
          <Pressable style={s.primary} onPress={() => void commit()}>
            <Text style={s.primaryT}>
              IMPORT {report.sets.length} SETS
              {report.extras && report.extras.routines.length > 0
                ? ` + ${report.extras.routines.length} ROUTINES`
                : ''}
            </Text>
          </Pressable>
        </>
      ) : null}

      {food ? (
        <>
          <Label>FOUND</Label>
          <Card>
            <Text style={s.big}>{food.logs.length}</Text>
            <Text style={s.sub}>
              {food.format === 'cronometer' ? 'foods' : 'meal totals'} in {food.filename} (
              {food.format === 'cronometer' ? 'Cronometer' : 'MyFitnessPal'}) ·{' '}
              {new Set(food.logs.map((l) => l.date)).size} days
            </Text>
            {food.format === 'myfitnesspal' ? (
              <Text style={s.sub}>
                MyFitnessPal&apos;s export has each meal&apos;s totals, not the foods in it, so each
                meal comes in as one entry. Your daily numbers are right.
              </Text>
            ) : null}
            {food.skipped.length > 0 ? (
              <Text style={s.sub}>
                {food.skipped.length} row{food.skipped.length === 1 ? '' : 's'} could not be read (first: line{' '}
                {food.skipped[0].row}, {food.skipped[0].reason})
              </Text>
            ) : null}
          </Card>
          <Pressable style={s.primary} onPress={() => void commitFood()}>
            <Text style={s.primaryT}>IMPORT {food.logs.length} ENTRIES</Text>
          </Pressable>
        </>
      ) : null}

      {doneFood ? (
        <>
          <Label>DONE</Label>
          <Card>
            <Text style={s.big}>{doneFood.added}</Text>
            <Text style={s.sub}>food entries across {doneFood.days} days</Text>
            {doneFood.duplicatesSkipped > 0 ? (
              <Text style={s.sub}>{doneFood.duplicatesSkipped} already imported, left alone</Text>
            ) : null}
          </Card>
          <Pressable style={s.primary} onPress={() => router.replace('/(tabs)/fuel')}>
            <Text style={s.primaryT}>OPEN FUEL</Text>
          </Pressable>
        </>
      ) : null}

      {done ? (
        <>
          <Label>DONE</Label>
          <Card>
            <Text style={s.big}>{done.setsAdded}</Text>
            <Text style={s.sub}>
              sets across {done.sessionsAdded} sessions · {done.exercisesCreated} new exercises
            </Text>
            {done.duplicatesSkipped > 0 ? (
              <Text style={s.sub}>
                {done.duplicatesSkipped} already imported, left alone
              </Text>
            ) : null}
            {doneExtras ? <ExtrasDone done={doneExtras} /> : null}
          </Card>
          <Pressable style={s.primary} onPress={() => router.replace('/(tabs)/train')}>
            <Text style={s.primaryT}>OPEN TRAIN</Text>
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}

/**
 * What else is in the file besides sets.
 *
 * Listed before the import runs, because a routine is a different kind of thing
 * from a logged set and the user should know both are coming. Only what is
 * actually there is mentioned — a file with no routines says nothing about
 * routines rather than reporting a zero.
 */
function ExtrasFound({ extras, og }: { extras: ImportExtras; og?: OpenGymReport }) {
  const lines: string[] = [];
  if (extras.routines.length > 0) {
    const n = extras.routines.reduce((t, r) => t + r.exercises.length, 0);
    lines.push(`${extras.routines.length} routines · ${n} exercises between them`);
  }
  if (extras.exercises.length > 0) lines.push(`${extras.exercises.length} exercises you created`);
  if (extras.weights.length > 0) lines.push(`${extras.weights.length} weigh-ins`);
  if (lines.length === 0) return null;

  return (
    <View style={s.skipped}>
      <Text style={s.skippedH}>Also in this file</Text>
      {lines.map((l) => (
        <Text key={l} style={s.skippedL}>
          {l}
        </Text>
      ))}
      {extras.routines.length > 0 ? (
        <Text style={s.skippedL}>
          {extras.routines.map((r) => r.name).join(', ')}
        </Text>
      ) : null}
      {og && og.exercisesWithoutMuscles > 0 ? (
        <Text style={s.skippedL}>
          {og.exercisesWithoutMuscles} of them have no muscles recorded in the backup. They come
          in blank rather than guessed — tag them in the library and they start colouring the
          muscle map.
        </Text>
      ) : null}
      <Text style={s.skippedL}>
        Routines are plans, not training. They will not appear on the muscle map until you run
        one.
      </Text>
    </View>
  );
}

/** The same again, after the write, reporting what actually landed. */
function ExtrasDone({ done }: { done: ExtrasOutcome }) {
  const lines: string[] = [];
  if (done.routinesAdded > 0) lines.push(`${done.routinesAdded} routines added`);
  if (done.routinesSkipped > 0) {
    lines.push(`${done.routinesSkipped} routines already had that name, left alone`);
  }
  if (done.exercisesFilledIn > 0) {
    lines.push(`${done.exercisesFilledIn} exercises gained the muscles they were missing`);
  }
  if (done.weightsAdded > 0) lines.push(`${done.weightsAdded} weigh-ins added`);
  if (done.weightsSkipped > 0) lines.push(`${done.weightsSkipped} weigh-ins already recorded`);
  if (lines.length === 0) return null;

  return (
    <View style={s.skipped}>
      {lines.map((l) => (
        <Text key={l} style={s.skippedL}>
          {l}
        </Text>
      ))}
    </View>
  );
}

const s = themedStyles(() => StyleSheet.create({
    units: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
    unit: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center' },
    unitOn: { backgroundColor: colors.accent, borderColor: colors.accent },
    unitT: { fontFamily: fonts.pixel, fontSize: 10, color: colors.textMuted },
    unitTOn: { color: colors.onAccent },
  center: { paddingVertical: 24, alignItems: 'center' },
  err: { color: colors.danger, fontSize: 13, lineHeight: 19, fontFamily: fonts.body },
  big: { color: colors.text, fontSize: 30, fontFamily: fonts.bodyBold, letterSpacing: -1 },
  sub: { color: colors.textMuted, fontSize: 13, marginTop: 4, fontFamily: fonts.body },
  skipped: {
    marginTop: spacing.md,
    borderLeftWidth: 2,
    borderLeftColor: colors.borderBright,
    paddingLeft: 11,
  },
  skippedH: { color: colors.text, fontSize: 12.5, fontFamily: fonts.bodySemi },
  skippedL: { color: colors.textDim, fontSize: 12, marginTop: 3, fontFamily: fonts.body },
  primary: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryT: { fontFamily: fonts.pixel, fontSize: 10, color: colors.onAccent, letterSpacing: 1 },
}));
