import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDb } from '@/db/DatabaseProvider';
import { isOnboardingComplete } from '@/db/settings-queries';
import { colors, themedStyles } from '@/lib/theme';
import { PixelSpinner } from '@/components/fx/PixelSpinner';

/**
 * After DB import, redirect to /onboarding when profile incomplete.
 * Skips while already on the onboarding route.
 */
export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { ready } = useDb();
  const router = useRouter();
  const pathname = usePathname();
  const [checked, setChecked] = useState(false);
  const [complete, setComplete] = useState(true);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      const done = await isOnboardingComplete();
      if (cancelled) return;
      setComplete(done);
      setChecked(true);
      const onOnboarding = pathname?.includes('onboarding');
      if (!done && !onOnboarding) {
        router.replace('/onboarding');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, pathname, router]);

  if (!ready || !checked) {
    return (
      <View style={styles.center}>
        <PixelSpinner color={colors.accent} />
      </View>
    );
  }

  // Cover the screens rather than unmounting them: finishing setup changes the
  // path before the profile is read again, and taking the navigator away in that
  // moment sent it into an update loop that left a blank screen.
  const hidden = !complete && !pathname?.includes('onboarding');
  return (
    <View style={styles.fill}>
      {children}
      {hidden ? (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <PixelSpinner color={colors.accent} />
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  fill: { flex: 1 },
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
