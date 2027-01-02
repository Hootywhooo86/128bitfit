import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { MuscleMan3D } from '@/components/MuscleMan3D';
import { Card, Label, Note, PixelButton, Screen } from '@/components/ui';
import { useDb } from '@/db/DatabaseProvider';
import { gameOn, loadGame } from '@/db/game-queries';
import { saveGear } from '@/db/gear-settings';
import { getMuscleTally } from '@/db/muscle-queries';
import { GEAR, GEAR_SLOTS, gearItem, isStarter, isUnlocked, type Earned, type GearItem, type GearSlot, type Worn } from '@/lib/game/gear';
import { TROPHIES } from '@/lib/game/trophies';
import { useGear } from '@/lib/gear';
import { emptyTally, type MuscleTally } from '@/lib/muscle-load';
import { colors, fonts, spacing, themedStyles } from '@/lib/theme';

const trophy = (g: GearItem) => TROPHIES.find((t) => t.id === g.trophy);

/**
 * The muscle man's wardrobe. Tap an unlocked piece to put it on; it is saved
 * at once. Tap a locked one to see it on him and how to earn it.
 */
export default function WardrobeScreen() {
  const { ready } = useDb();
  const router = useRouter();
  const worn = useGear();
  const [trying, setTrying] = useState<GearItem | null>(null);
  const [tally, setTally] = useState<MuscleTally>(emptyTally);
  /** Null while it loads, and with the game off: then only the starters are known to be yours. */
  const [earned, setEarned] = useState<Earned | null>(null);
  const [game, setGame] = useState<'loading' | 'on' | 'off' | 'failed'>('loading');

  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      let live = true;
      void getMuscleTally(new Date(Date.now() - 7 * 86_400_000))
        .then((t) => live && setTally(t))
        .catch(() => undefined);
      void (async () => {
        try {
          const on = await gameOn();
          const view = on ? await loadGame() : null;
          if (!live) return;
          setGame(on ? 'on' : 'off');
          if (!view) return setEarned(null);
          const ids = view.trophies.filter((t) => t.earnedAt || view.unlockedAt[t.id]).map((t) => t.id);
          setEarned({ level: view.progress.level, trophies: new Set(ids) });
        } catch {
          if (live) setGame('failed');
        }
      })();
      return () => {
        live = false;
      };
    }, [ready])
  );

  const open = (g: GearItem) => isStarter(g) || (earned != null && isUnlocked(g, earned));
  const put = (slot: GearSlot, g: GearItem | null) => {
    setTrying(null);
    const next: Worn = { ...worn };
    if (g) next[slot] = g.id;
    else delete next[slot];
    void saveGear(next).catch((e) =>
      Alert.alert('Not saved', `That outfit wasn't saved: ${e instanceof Error ? e.message : String(e)}`)
    );
  };
  const shown: Worn = trying ? { ...worn, [trying.slot]: trying.id } : worn;
  const howTo = (g: GearItem) => (g.trophy ? `${trophy(g)?.name}: ${trophy(g)?.how}` : `Reach level ${g.level}.`);

  return (
    <Screen section="Wardrobe" back>
      <Card>
        <MuscleMan3D tally={tally} worn={shown} empty="Grey until you train. His colours are your last 7 days." />
      </Card>

      {trying ? (
        <Card>
          <Text style={s.tryHead}>TRYING ON · {trying.name.toUpperCase()}</Text>
          <Text style={s.tryHow}>Not yours yet. {howTo(trying)}</Text>
          <PixelButton label="TAKE IT OFF" onPress={() => setTrying(null)} />
        </Card>
      ) : null}
      {game === 'failed' ? <Text style={s.warn}>Could not check what you have unlocked, so only the starter gear can be worn.</Text> : null}
      {game === 'off' ? (
        <Card onPress={() => router.push('/settings')}>
          <Text style={s.tryHow}>The game layer is off, so levels and trophies are not counted. Turn it on in Settings to unlock more ›</Text>
        </Card>
      ) : null}

      {GEAR_SLOTS.map(({ slot, label }) => (
        <View key={slot}>
          <Label>{label}</Label>
          <View style={s.chips}>
            <Chip name="Nothing" on={!shown[slot]} onPress={() => put(slot, null)} />
            {GEAR.filter((g) => g.slot === slot).map((g) => {
              // Something already on stays his, whatever can be checked right now.
              const mine = open(g) || worn[slot] === g.id;
              return (
                <Chip
                  key={g.id}
                  name={g.name}
                  on={shown[slot] === g.id}
                  lock={mine ? undefined : g.trophy ? (trophy(g)?.name ?? 'TROPHY') : `LV ${g.level}`}
                  onPress={() => (mine ? put(slot, gearItem(g.id)!) : setTrying(g))}
                />
              );
            })}
          </View>
        </View>
      ))}
      <View style={{ height: spacing.lg }} />
      <Note>
        He wears this on the muscle map, in every exercise and on his home-screen widget. Every piece is free and earned by
        training. Nothing here is for sale.
      </Note>
    </Screen>
  );
}

function Chip({ name, on, lock, onPress }: { name: string; on: boolean; lock?: string; onPress: () => void }) {
  return (
    <Pressable
      style={[s.chip, on && s.chipOn, lock != null && !on && s.chipLocked]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={lock ? `${name}, locked: ${lock}. Tap to try on.` : name}
    >
      <Text style={[s.chipText, on && s.chipTextOn]}>{name}</Text>
      {lock ? <Text style={s.lock}>{lock}</Text> : null}
    </Pressable>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 44, justifyContent: 'center', borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, paddingVertical: 8, paddingHorizontal: 12 },
    chipOn: { borderColor: colors.accent },
    chipLocked: { borderStyle: 'dashed' },
    chipText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.text },
    chipTextOn: { color: colors.accent },
    lock: { fontFamily: fonts.pixel, fontSize: 8, letterSpacing: 0.5, color: colors.textMuted, marginTop: 4 },
    tryHead: { fontFamily: fonts.pixel, fontSize: 10, letterSpacing: 1, color: colors.accent },
    tryHow: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.textMuted, marginVertical: 8 },
    warn: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginBottom: spacing.sm },
  })
);
