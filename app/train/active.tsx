import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { PixelTrophy } from '@/components/PixelTrophy';
import { Bounce } from '@/components/fx/Bounce';
import { PixelConfetti } from '@/components/fx/PixelConfetti';
import { useAccent } from '@/lib/accent';
import { PixelButton } from '@/components/ui';
import { RestTimerBar } from '@/components/RestTimerBar';
import {
  addSet,
  completeSession,
  deleteSet,
  discardSession,
  liveRecordFor,
  loadActiveWorkout,
  moveSessionExercise,
  toggleSupersetWithNext,
  removeSessionExercise,
  setSessionExerciseNote,
  updateSet,
  type ActiveWorkout,
  setSessionExerciseTrack,
  type SessionExerciseWithMeta,
} from '@/db/workout-queries';
import type { WorkoutSet } from '@/db/schema';
import { loadSessionSets } from '@/db/workout/live-sets';
import { withPatchedSets, withSets } from '@/lib/live-workout';
import { carryDown, describeNext, finishNote, nextSetToLog } from '@/lib/next-set';
import { haptic } from '@/lib/haptics';
import { loadFxPrefs } from '@/lib/fx-prefs';
import { getAppSettings, type WeightUnit } from '@/db/settings-queries';
import { afterSupersetTick, supersetLabels } from '@/lib/superset';
import { DEFAULT_REST_SECONDS, useRestTimer } from '@/lib/rest-timer';
import { shouldKeepAwake } from '@/lib/session-awake';
import { useSessionAwake } from '@/lib/use-session-awake';
import { colors } from '@/lib/theme';
import { sessionStats } from '@/lib/session-stats';
import { formatLoadDistance } from '@/lib/track-mode';
import type { SetPatch, SetValues } from '@/components/workout/types';
import { activeWorkoutStyles as styles } from '@/components/workout/active-styles';
import { Elapsed } from '@/components/workout/Elapsed';
import { ExerciseCard } from '@/components/workout/ExerciseCard';
import { WorkoutMuscleCard } from '@/components/workout/WorkoutMuscleCard';
import { PixelSpinner } from '@/components/fx/PixelSpinner';

/** A crash here shows a screen with Try again, instead of closing the app. */
export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';

function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardDidShow', () => setUp(true)),
      Keyboard.addListener('keyboardDidHide', () => {
        // Android can hide the keyboard and leave the box focused, its number
        // unsaved. Ending the edit saves it, a beat before the button returns.
        Keyboard.dismiss();
        setTimeout(() => setUp(false), 150);
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return up;
}

export default function ActiveWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const timer = useRestTimer();
  const [workout, setWorkout] = useState<ActiveWorkout | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const typing = useKeyboardUp();
  /** The big LOG button rests for a beat after a tap, so a double tap logs one set. */
  const [logging, setLogging] = useState(false);
  const [keepAwake, setKeepAwake] = useState(false);
  const [units, setUnits] = useState<WeightUnit>('lb');
  const [currentExerciseId, setCurrentExerciseId] = useState<string | null>(null);
  /** Sets ticked this visit that were records, for the trophy on the row. */
  const [prSets, setPrSets] = useState<ReadonlySet<string>>(new Set());
  const [prBanner, setPrBanner] = useState<{ name: string; note: string; at: number } | null>(null);
  const accent = useAccent();
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
  }, []);

  const sessionId = id ? decodeURIComponent(id) : '';

  useSessionAwake(shouldKeepAwake(keepAwake, workout?.session.status));

  useEffect(() => {
    let alive = true;
    // Read now, so the first tick's haptic does not wait on it.
    void loadFxPrefs();
    void getAppSettings()
      .then((settings) => {
        if (!alive) return;
        setKeepAwake(settings.keepAwake);
        setUnits(settings.units);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const w = await loadActiveWorkout(sessionId);
    setWorkout(w);
    if (!w) return;
    // Keep the user's choice of current exercise across reloads; only pick one
    // when there is none yet, or when the chosen one was removed or swapped out.
    setCurrentExerciseId((prev) => {
      if (prev && w.exercises.some((ex) => ex.id === prev)) return prev;
      const firstOpen = w.exercises.find((ex) => ex.sets.some((s) => !s.completed));
      return firstOpen?.id ?? w.exercises[0]?.id ?? null;
    });
  }, [sessionId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      setLoadError(null);
      refresh()
        .catch((e) => setLoadError(e instanceof Error ? e.message : String(e)))
        .finally(() => setLoading(false));
    }, [refresh])
  );

  /**
   * Re-reads only this session's sets and merges them in. For changes that
   * touch nothing but sets — a tick, an untick, a set added or removed — this
   * is everything a full reload would change (bests, last time and the
   * suggestion come from other sessions), at one indexed query instead of a
   * workout's worth of history queries. See db/live-workout-db.test.ts.
   */
  const refreshSets = useCallback(async () => {
    const rows = await loadSessionSets(sessionId);
    setWorkout((w) => (w ? withSets(w, rows) : w));
  }, [sessionId]);


  /**
   * Writes a set's numbers, and gives the sets after it the same ones where
   * they were only copies: change 135 to 145 once and the rest follow. Sets
   * you planned differently, warm-ups and drop sets stay put (lib/next-set).
   * On screen at once, without a reload.
   */
  const saveSet = async (se: SessionExerciseWithMeta, setId: string, patch: SetPatch) => {
    const patches = new Map<string, SetPatch>([[setId, patch], ...carryDown(se.sets, setId, patch)]);
    // Numbers show at once; a tick only shows once it is saved and read back.
    const shown = new Map(patches);
    const { completed: _tick, ...numbers } = patch;
    shown.set(setId, numbers);
    setWorkout((w) => (w ? withPatchedSets(w, shown) : w));
    try {
      await Promise.all([...patches].map(([id, p]) => updateSet(id, p)));
    } catch (e) {
      // Put back what is really stored, then let the caller say so.
      await refreshSets().catch(() => undefined);
      throw e;
    }
  };

  const onMarkComplete = async (
    se: SessionExerciseWithMeta,
    set: WorkoutSet,
    values: SetValues
  ) => {
    // One write: the tick, the numbers, and the unit they were typed in.
    await saveSet(se, set.id, {
      completed: true,
      reps: values.reps,
      weight: values.weight,
      distanceM: values.distanceM,
      ...(values.weight != null ? { weightUnit: units } : {}),
    });
    haptic('set');
    // A superset rests only after its last exercise; before that, go
    // straight on to the partner.
    const after = workout ? afterSupersetTick(workout.exercises, se.id) : { rest: true, nextCurrentId: se.id };
    if (after.rest) {
      const rest = se.restSeconds ?? DEFAULT_REST_SECONDS;
      timer.start(rest, se.id, sessionId);
    }
    if (after.nextCurrentId !== se.id) setCurrentExerciseId(after.nextCurrentId);
    await refreshSets();
    // After the tick has saved and the rest has started, so it never costs
    // the three seconds. A failed check just means no trophy this time.
    void liveRecordFor(set.id)
      .then((pr) => {
        if (pr.kinds.length === 0 || !pr.note) return;
        haptic('pr');
        setPrSets((prev) => new Set(prev).add(set.id));
        setPrBanner({ name: se.exerciseName, note: pr.note, at: Date.now() });
        if (bannerTimer.current) clearTimeout(bannerTimer.current);
        bannerTimer.current = setTimeout(() => setPrBanner(null), 5000);
      })
      .catch(() => undefined);
  };

  const supersetTags = supersetLabels(workout?.exercises ?? []);
  // Changes whenever a set is ticked or unticked, or an exercise swapped.
  const tallyVersion = (workout?.exercises ?? [])
    .map((ex) => `${ex.exerciseId}:${ex.sets.filter((st) => st.completed).length}`)
    .join(',');

  const onFinish = () => {
    Alert.alert('Finish workout?', finishNote(workout?.exercises.flatMap((ex) => ex.sets) ?? []), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Finish',
        onPress: async () => {
          try {
            await completeSession(sessionId);
          } catch (e) {
            Alert.alert('Not finished yet', e instanceof Error ? e.message : String(e));
            return;
          }
          timer.skip();
          router.replace(`/train/summary?id=${encodeURIComponent(sessionId)}&fresh=1`);
        },
      },
    ]);
  };

  const onDiscard = () => {
    Alert.alert('Discard workout?', 'It stays in your history, marked discarded.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: async () => {
          try {
            await discardSession(sessionId);
          } catch (e) {
            Alert.alert('Not discarded', e instanceof Error ? e.message : String(e));
            return;
          }
          timer.skip();
          router.replace('/(tabs)/train');
        },
      },
    ]);
  };

  /** Runs a write, then reloads; a failure is said, not swallowed. */
  const act = async (work: () => Promise<unknown>, reload: () => Promise<void> = refresh) => {
    try {
      await work();
    } catch (e) {
      Alert.alert('That did not save', e instanceof Error ? e.message : String(e));
    }
    await reload();
  };
  /** The same, for a write that changes only sets. */
  const actSets = (work: () => Promise<unknown>) => act(work, refreshSets);

  if (loading && !workout) {
    return (
      <View style={styles.center}>
        <PixelSpinner color={colors.accent} />
      </View>
    );
  }

  // "No active workout" would be a lie: it is there, it could not be read.
  if (loadError && !workout) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Could not open your workout: {loadError}. Your sets are still saved.</Text>
        <Pressable
          style={styles.secondaryBtn}
          onPress={() => {
            setLoadError(null);
            setLoading(true);
            refresh()
              .catch((e) => setLoadError(e instanceof Error ? e.message : String(e)))
              .finally(() => setLoading(false));
          }}
        >
          <Text style={styles.secondaryBtnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!workout || workout.session.status !== 'in_progress') {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>No active workout.</Text>
        <Pressable style={styles.secondaryBtn} onPress={() => router.replace('/(tabs)/train')}>
          <Text style={styles.secondaryBtnText}>Back to Train</Text>
        </Pressable>
      </View>
    );
  }

  const allSets = workout.exercises.flatMap((ex) => ex.sets);
  const stats = sessionStats(allSets, units);
  // Hidden while the keyboard is up: a number half typed is not saved yet, and
  // the button would log the old one.
  const next = typing ? null : nextSetToLog(workout.exercises, currentExerciseId);
  const logNext = () => {
    if (!next || logging) return;
    setLogging(true);
    setTimeout(() => setLogging(false), 1200);
    void onMarkComplete(next.exercise, next.set, {
      weight: next.set.weight,
      reps: next.set.reps,
      distanceM: next.set.distanceM,
    }).catch((e) => Alert.alert('That set did not save', e instanceof Error ? e.message : String(e)));
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Workout',
          headerRight: () => (
            <Pressable onPress={onFinish} hitSlop={8}>
              <Text style={{ color: colors.accent, fontWeight: '800' }}>Finish</Text>
            </Pressable>
          ),
        }}
      />
      <View style={styles.container}>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statV}>
              {stats.setsDone}/{stats.setsTotal}
            </Text>
            <Text style={styles.statL}>SETS</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statV}>
              {stats.volume.toLocaleString()}
              {stats.volumePartial ? '+' : ''}
            </Text>
            <Text style={styles.statL}>{units.toUpperCase()} VOLUME</Text>
          </View>
          {stats.loadDistance != null ? (
            <View
              style={styles.stat}
              accessible
              accessibilityLabel={`Weight times distance: ${formatLoadDistance(stats.loadDistance, units)}`}
            >
              <Text style={styles.statV}>{stats.loadDistance.toLocaleString()}</Text>
              <Text style={styles.statL}>{units.toUpperCase()} × METRES</Text>
            </View>
          ) : null}
          <View style={styles.stat}>
            <Elapsed since={workout.session.startedAt} style={styles.statV} />
            <Text style={styles.statL}>ELAPSED</Text>
          </View>
        </View>
        <RestTimerBar />
        {prBanner ? (
          <Pressable key={prBanner.at} style={styles.prBanner} onPress={() => setPrBanner(null)}>
            <PixelConfetti color={accent} height={70} />
            <Bounce>
              <PixelTrophy size={32} />
            </Bounce>
            <View style={{ flex: 1 }}>
              <Text style={styles.prBannerHead}>NEW PR · {prBanner.name.toUpperCase()}</Text>
              <Text style={styles.prBannerNote}>{prBanner.note}</Text>
            </View>
          </Pressable>
        ) : null}
        <ScrollView contentContainerStyle={{ paddingBottom: 100 }} keyboardShouldPersistTaps="handled">
          {/*
            At the top, compact, and scrolls away with the list. Its version
            changes whenever a set is ticked or unticked, or an exercise swapped.
          */}
          <WorkoutMuscleCard
            compact
            sessionId={sessionId}
            version={tallyVersion}
          />
          {workout.exercises.length === 0 ? (
            <Text style={styles.empty}>
              No exercises yet. Add one from the library to start logging sets.
            </Text>
          ) : (
            workout.exercises.map((se, idx) => (
              <ExerciseCard
                key={se.id}
                se={se}
                index={idx}
                total={workout.exercises.length}
                units={units}
                isCurrent={se.id === currentExerciseId}
                tallyVersion={tallyVersion}
                onSetCurrent={() => setCurrentExerciseId(se.id)}
                onHow={() => router.push({ pathname: '/exercise/[id]', params: { id: se.exerciseId } })}
                onAddPhoto={() => router.push({ pathname: '/exercise/new', params: { id: se.exerciseId } })}
                onMove={(by) => void act(() => moveSessionExercise(se.id, by))}
                supersetLabel={supersetTags.get(se.id) ?? null}
                onPlates={(w) => router.push({ pathname: '/train/plates', params: { target: String(w) } })}
                onSwap={() =>
                  router.push({ pathname: '/train/add-exercise', params: { sessionId, swap: se.id } })
                }
                onOptions={() =>
                  Alert.alert(se.exerciseName, undefined, [
                    {
                      text: se.supersetGroup ? 'Remove from superset' : 'Superset with next',
                      onPress: () => void act(() => toggleSupersetWithNext(se.id)),
                    },
                    {
                      text: 'Remove from workout',
                      style: 'destructive',
                      onPress: () =>
                        Alert.alert(
                          'Remove this exercise?',
                          se.sets.some((s) => s.completed)
                            ? 'Its logged sets are deleted with it.'
                            : 'It has no logged sets.',
                          [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Remove', style: 'destructive', onPress: () => void act(() => removeSessionExercise(se.id)) },
                          ]
                        ),
                    },
                    { text: 'Cancel', style: 'cancel' },
                  ])
                }
                onSaveNote={(note) => void act(() => setSessionExerciseNote(se.id, note))}
                onAddSet={() => void actSets(() => addSet(se.id))}
                onAddWarmupSet={() => void actSets(() => addSet(se.id, { isWarmup: true }))}
                onAddDropSet={() => void actSets(() => addSet(se.id, { setType: 'drop' }))}
                onAddRestPause={() => void actSets(() => addSet(se.id, { setType: 'rp' }))}
                onRemoveLastSet={() => {
                  const last = se.sets[se.sets.length - 1];
                  if (!last) return;
                  if (!last.completed) return void actSets(() => deleteSet(last.id));
                  Alert.alert('Remove the last set?', 'It is already logged — removing it deletes it.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Remove', style: 'destructive', onPress: () => void actSets(() => deleteSet(last.id)) },
                  ]);
                }}
                onComplete={(set, values) =>
                  void onMarkComplete(se, set, values).catch((e) =>
                    // Rare — SQLite on the phone — but a tick that did not
                    // save must not look like one that did.
                    Alert.alert('That set did not save', e instanceof Error ? e.message : String(e))
                  )
                }
                onUncomplete={(set) => {
                  setPrSets((prev) => {
                    const next = new Set(prev);
                    next.delete(set.id);
                    return next;
                  });
                  void actSets(() => updateSet(set.id, { completed: false }));
                }}
                prSets={prSets}
                onTrack={(mode) => void act(() => setSessionExerciseTrack(se.id, mode))}
                onUseSuggestion={(sug) =>
                  void actSets(() => {
                    const open = se.sets.filter((st) => !st.completed && !st.isWarmup);
                    if (sug.kind === 'plan') {
                      // Set by set, in order: a 5/3/1 wave climbs.
                      return Promise.all(
                        open
                          .slice(0, sug.sets.length)
                          .map((st, i) => updateSet(st.id, { weight: sug.sets[i].weight, reps: sug.sets[i].reps, weightUnit: sug.unit }))
                      );
                    }
                    if (sug.kind === 'reps') return Promise.resolve([]);
                    return Promise.all(open.map((st) => updateSet(st.id, { weight: sug.weight, weightUnit: sug.unit })));
                  })
                }
                onSave={(setId, patch) => {
                  // Written straight through without a reload, so stepping a
                  // weight never waits on the whole workout being re-read.
                  void saveSet(se, setId, patch).catch((e) =>
                    Alert.alert('That did not save', e instanceof Error ? e.message : String(e))
                  );
                }}
              />
            ))
          )}
        </ScrollView>

        {next ? (
          <View style={styles.nextBar}>
            <PixelButton
              label={logging ? 'LOGGED' : `LOG  ${describeNext(next.set, units)}`}
              onPress={logNext}
            />
            <Text style={styles.nextText} numberOfLines={1}>
              {next.exercise.exerciseName} · set {next.number} of {next.exercise.sets.length}
            </Text>
          </View>
        ) : null}
        <View style={styles.footer}>
          <Pressable
            style={styles.addBtn}
            onPress={() =>
              router.push(`/train/add-exercise?sessionId=${encodeURIComponent(sessionId)}`)
            }
          >
            <Text style={styles.addBtnText}>+ Add exercise</Text>
          </Pressable>
          <Pressable style={styles.discardLink} onPress={onDiscard}>
            <Text style={styles.discardLinkText}>Discard</Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}
