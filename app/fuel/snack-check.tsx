import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Card, Label, MenuRow, PixelButton, Screen } from '@/components/ui';
import { addWater } from '@/db/food-queries';
import { startSnackTimer } from '@/lib/nudge-notifications';
import { say } from '@/lib/say';
import { colors, fonts, themedStyles } from '@/lib/theme';

const GLASS_ML = 250;
const WAIT_MINUTES = 10;

/**
 * Where the water reminder lands. Three ways on, and none of them is wrong.
 *
 * It must never argue with hunger: eating is always one tap away, nothing is
 * scored, and no calorie figure appears here.
 */
export default function SnackCheckScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    try {
      say(await work());
    } catch (e) {
      say(`That did not work: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen section="Want a snack?" back>
      <Card>
        <Text style={s.big}>Water first.</Text>
        <Text style={s.t}>Cravings often pass in a few minutes. Hunger does not.</Text>
        <PixelButton
          label="I DRANK A GLASS"
          onPress={() =>
            void run(async () => {
              await addWater(GLASS_ML);
              return `Logged ${GLASS_ML} ml of water.`;
            })
          }
        />
      </Card>

      <Label>THEN</Label>
      <MenuRow
        icon="timer"
        name={`Wait ${WAIT_MINUTES} minutes`}
        sub="Go do something with your hands. I will check back."
        onPress={() =>
          void run(async () => (await startSnackTimer(WAIT_MINUTES)) ?? `I will check back in ${WAIT_MINUTES} minutes.`)
        }
      />
      <MenuRow
        icon="fork-knife"
        name="I am actually hungry"
        sub="Then eat. Something with protein keeps you full longer."
        onPress={() => router.push('/fuel/add?meal=snack')}
      />
      <MenuRow
        icon="gear"
        name="Change this reminder"
        sub="Your words, your times"
        onPress={() => router.push('/fuel/reminders')}
      />
    </Screen>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    big: { fontSize: 22, color: colors.text, fontFamily: fonts.bodySemi },
    t: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 14, fontFamily: fonts.body },
  })
);
