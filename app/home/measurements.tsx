import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { useDb } from '@/db/DatabaseProvider';
import { addMeasurements, deleteMeasurement, listMeasurements } from '@/db/measurement-queries';
import { listProgressPhotos } from '@/db/photo-queries';
import type { BodyMeasurement, ProgressPhoto } from '@/db/schema';
import { getAppSettings } from '@/db/settings-queries';
import {
  SITE_LABEL,
  SITES,
  checkIns,
  siteTrends,
  tapeUnitFor,
  thenVsNow,
  trendLine,
  type CheckIn,
  type Site,
  type SiteTrend,
  type TapeUnit,
} from '@/lib/measurements';
import { colors, fonts, spacing, themedStyles } from '@/lib/theme';
import { Card, CardHead, Screen } from '@/components/ui';
import { PixelSpinner } from '@/components/fx/PixelSpinner';

const LINE_H = 36;

function TrendSpark({ t }: { t: Extract<SiteTrend, { status: 'trend' }> }) {
  const [w, setW] = useState(0);
  const vals = t.points.map((p) => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const t0 = t.points[0].at.getTime();
  const span = Math.max(1, t.points[t.points.length - 1].at.getTime() - t0);
  const pts = t.points
    .map((p) => {
      const x = ((p.at.getTime() - t0) / span) * (w - 4) + 2;
      const y = hi === lo ? LINE_H / 2 : LINE_H - 2 - ((p.value - lo) / (hi - lo)) * (LINE_H - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <View style={{ height: LINE_H }} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      {w > 0 ? (
        <Svg width={w} height={LINE_H}>
          <Polyline points={pts} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinejoin="round" />
        </Svg>
      ) : null}
    </View>
  );
}

function CheckInSide({ title, c, unit }: { title: string; c: CheckIn; unit: TapeUnit }) {
  const when = new Date(`${c.day}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <View style={s.side}>
      <Text style={s.sideT}>{title}</Text>
      <Image source={{ uri: c.photo.uri }} style={s.sideImg} resizeMode="cover" />
      <Text style={s.meta}>{when}</Text>
      {SITES.filter((k) => c.measures[k] != null).map((k) => (
        <Text key={k} style={s.sideM}>
          {SITE_LABEL[k]} {c.measures[k]} {unit}
        </Text>
      ))}
    </View>
  );
}

export default function MeasurementsScreen() {
  const { ready } = useDb();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<BodyMeasurement[]>([]);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [unit, setUnit] = useState<TapeUnit>('in');
  const [draft, setDraft] = useState<Partial<Record<Site, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    try {
      const [settings, list, pics] = await Promise.all([getAppSettings(), listMeasurements(), listProgressPhotos()]);
      setUnit(tapeUnitFor(settings.units));
      setRows(list);
      setPhotos(pics);
    } catch (e) {
      setError(`Couldn't load your measurements: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
    }
  }, [ready]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const onSave = async () => {
    if (busy) return;
    const values: Partial<Record<Site, number>> = {};
    for (const k of SITES) {
      const raw = draft[k]?.trim();
      if (!raw) continue;
      const n = Number(raw.replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0) {
        setError(`${SITE_LABEL[k]} needs a positive number.`);
        return;
      }
      values[k] = n;
    }
    if (Object.keys(values).length === 0) {
      setError('Fill in at least one measurement.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await addMeasurements(values, unit);
      setDraft({});
      await refresh();
    } catch (e) {
      setError(`Couldn't save: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const onDelete = (r: BodyMeasurement) => {
    Alert.alert('Delete entry?', `Remove ${SITE_LABEL[r.site]} ${r.value} ${r.unit}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteMeasurement(r.id);
            await refresh();
          } catch (e) {
            Alert.alert('Not deleted', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  if (!ready || loading) {
    return (
      <View style={s.center}>
        <PixelSpinner color={colors.accent} />
      </View>
    );
  }

  const parsed = rows.map((r) => ({ ...r, measuredAt: new Date(r.measuredAt) }));
  const trends = siteTrends(parsed, unit);
  const pair = thenVsNow(
    checkIns(
      photos.map((p) => ({ ...p, takenAt: new Date(p.takenAt) })),
      parsed,
      unit
    )
  );
  const recent = [...parsed].reverse().slice(0, 12);

  return (
    <Screen section="Measurements" back>
      <Text style={s.muted}>
        Tape measurements, in {unit === 'in' ? 'inches' : 'centimetres'} (follows your weight unit in Settings). Fill in
        only what you measured; blanks are skipped.
      </Text>

      <Card>
        <CardHead title="LOG" note="today" />
        <View style={s.grid}>
          {SITES.map((k) => (
            <View key={k} style={s.cell}>
              <Text style={s.label}>
                {SITE_LABEL[k]} ({unit})
              </Text>
              <TextInput
                style={s.input}
                value={draft[k] ?? ''}
                onChangeText={(v) => setDraft((d) => ({ ...d, [k]: v }))}
                keyboardType="decimal-pad"
                placeholder="—"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          ))}
        </View>
        {error ? <Text style={s.error}>{error}</Text> : null}
        <Pressable style={[s.add, busy && { opacity: 0.6 }]} onPress={() => void onSave()}>
          <Text style={s.addText}>{busy ? 'Saving…' : 'Save measurements'}</Text>
        </Pressable>
      </Card>

      <Card>
        <CardHead title="TRENDS" />
        {trends.map((t) => (
          <View key={t.site} style={s.trendRow}>
            <View style={s.trendHead}>
              <Text style={s.site}>{SITE_LABEL[t.site]}</Text>
              <Text style={t.status === 'none' ? s.dash : s.value}>
                {t.status === 'none' ? '—' : `${t.latest} ${unit}`}
              </Text>
            </View>
            <Text style={s.meta}>{trendLine(t, unit)}</Text>
            {t.status === 'trend' ? <TrendSpark t={t} /> : null}
          </View>
        ))}
      </Card>

      <Card>
        <CardHead title="THEN VS NOW" />
        {pair ? (
          <View style={s.pair}>
            <CheckInSide title="THEN" c={pair.then} unit={unit} />
            <CheckInSide title="NOW" c={pair.now} unit={unit} />
          </View>
        ) : (
          <Text style={s.muted}>
            A check-in is a progress photo and a measurement on the same day. Two check-ins show here side by side.
            Take photos from Train › Tools › Progress photos.
          </Text>
        )}
      </Card>

      {recent.length ? (
        <>
          <Text style={s.section}>Recent entries</Text>
          {recent.map((r) => (
            <Pressable key={r.id} style={s.row} onLongPress={() => onDelete(r)}>
              <Text style={s.site}>
                {SITE_LABEL[r.site]} {r.value} {r.unit}
              </Text>
              <Text style={s.meta}>
                {r.measuredAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · hold to delete
              </Text>
            </Pressable>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
    muted: { color: colors.textMuted, lineHeight: 20, marginBottom: spacing.md },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    cell: { width: '48%' },
    label: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginBottom: 4, marginTop: spacing.xs },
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
    error: { color: colors.text, marginTop: spacing.sm },
    add: { marginTop: spacing.md, backgroundColor: colors.accent, paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    addText: { color: colors.chipActiveText, fontWeight: '900' },
    trendRow: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
    trendHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    site: { color: colors.text, fontWeight: '700' },
    value: { color: colors.accent, fontWeight: '800', fontSize: 16 },
    dash: { color: colors.textMuted, fontWeight: '800', fontSize: 16 },
    meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    pair: { flexDirection: 'row', gap: spacing.sm },
    side: { flex: 1 },
    sideT: { color: colors.textMuted, fontFamily: fonts.pixel, fontSize: 10, marginBottom: 4 },
    sideImg: { width: '100%', aspectRatio: 3 / 4, borderRadius: 8, backgroundColor: colors.surfaceAlt },
    sideM: { color: colors.text, fontSize: 12, marginTop: 2 },
    section: {
      color: colors.textMuted,
      fontWeight: '700',
      fontSize: 12,
      letterSpacing: 1,
      textTransform: 'uppercase',
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    row: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
  })
);
