import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { PixelSpinner } from '@/components/fx/PixelSpinner';
import { Card, PixelButton, Screen } from '@/components/ui';
import { MEAL_TYPES, type MealType } from '@/db/schema';
import { parseDayKey } from '@/lib/fuel-day';
import { mealTimestamp } from '@/lib/meal-time';
import { say } from '@/lib/say';
import { keepSnap } from '@/lib/snap-store';
import { colors, fonts, themedStyles } from '@/lib/theme';
import { slotForHour } from '@/lib/usual-meals';

/**
 * One button. The photo waits in Fuel's "to sort" box and counts for nothing
 * until you sort it. No AI, no network, no questions here.
 */
export default function SnapScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ meal?: string; day?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meal: MealType = (MEAL_TYPES as readonly string[]).includes(params.meal ?? '')
    ? (params.meal as MealType)
    : slotForHour(new Date().getHours());

  const shoot = async () => {
    if (busy || !cameraReady || !camera.current) return;
    setBusy(true);
    setError(null);
    try {
      const shot = await camera.current.takePictureAsync({ quality: 0.6 });
      if (!shot?.uri) throw new Error('The camera did not return a photo.');
      const now = new Date();
      const day = parseDayKey(params.day);
      const today = !day || day.toDateString() === now.toDateString();
      await keepSnap(shot.uri, meal, today ? now : mealTimestamp(meal, day));
      say('Saved. Sort it in Fuel whenever you like.');
      // Opened from a notification or the widget there may be nothing behind it.
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/fuel');
    } catch (e) {
      setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
    }
  };

  return (
    <Screen section="Snap" back>
      {!permission ? (
        <View style={s.center}>
          <PixelSpinner color={colors.accent} />
        </View>
      ) : !permission.granted ? (
        <Card>
          <Text style={s.help}>Taking a photo needs the camera. It stays on this phone until you sort it.</Text>
          <PixelButton
            label={permission.canAskAgain ? 'ALLOW CAMERA' : 'OPEN PHONE SETTINGS'}
            onPress={() => void (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
          />
        </Card>
      ) : (
        <>
          <View style={s.cam}>
            <CameraView
              ref={camera}
              style={StyleSheet.absoluteFill}
              facing="back"
              onCameraReady={() => setCameraReady(true)}
            />
          </View>
          <PixelButton label={busy ? 'SAVING…' : 'SNAP'} onPress={() => void shoot()} />
          <Text style={s.help}>Saved as {meal}. You can change that when you sort it.</Text>
        </>
      )}
      {error ? <Text style={s.err}>{error}</Text> : null}
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    center: { paddingVertical: 80, alignItems: 'center' },
    cam: { height: 420, overflow: 'hidden', marginBottom: 14, backgroundColor: colors.surfaceAlt },
    help: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginVertical: 10, fontFamily: fonts.body },
    err: { color: colors.danger, fontSize: 13, lineHeight: 19, fontFamily: fonts.body },
  })
);
