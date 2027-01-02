import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { barBlocks } from '@/lib/fx-sprites';
import { MAX_XP_SETS_PER_SESSION, type LevelProgress } from '@/lib/game/xp';
import { useFrames, useReduceMotion } from '@/lib/motion';
import { colors, fonts, spacing, themedStyles } from '@/lib/theme';

const BLOCKS = 16;
/** Where the +N XP sits per frame as it floats up into place: whole points. */
const FLOAT = [12, 8, 4, 1, 0];
const FRAME_MS = 50;

/**
 * "+N XP" floating up into place, then the level bar filling block by block
 * from where it stood before this session to where it stands now. If the
 * session crossed a level the bar fills from empty — the LEVEL UP! banner
 * says the rest.
 *
 * In-app only, accent and greys only. `xp` is this session's own sets and
 * nothing else, and the line under the bar says so: quest bonuses arrive
 * with the game screen, not here. Still with Reduce motion on.
 */
export function XpGain({
  xp,
  progress,
  sets,
  color,
}: {
  xp: number;
  progress: LevelProgress;
  sets: number;
  color: string;
}) {
  const still = useReduceMotion();
  const beforeInto = progress.into - xp;
  const from = progress.span == null ? BLOCKS : beforeInto < 0 ? 0 : barBlocks(beforeInto / progress.span, BLOCKS);
  const to = progress.span == null ? BLOCKS : barBlocks(progress.into / progress.span, BLOCKS);
  const fillFrames = Math.max(0, to - from);
  const frame = useFrames(FLOAT.length + fillFrames + 1, FRAME_MS, !still, false);
  const rise = still ? 0 : FLOAT[Math.min(frame, FLOAT.length - 1)];
  const filled = still ? to : Math.min(to, from + Math.max(0, frame - FLOAT.length + 1));
  const toNext = progress.span == null ? null : progress.span - progress.into;

  return (
    <View
      style={s.wrap}
      accessible
      accessibilityLabel={`Plus ${xp} XP. Level ${progress.level}${toNext != null ? `, ${toNext} XP to the next` : ''}.`}
    >
      <View style={s.top}>
        <Text style={[s.gain, { color, transform: [{ translateY: rise }], opacity: still || frame > 0 ? 1 : 0 }]}>
          +{xp} XP
        </Text>
        <Text style={s.level}>LV {progress.level}</Text>
      </View>
      <View style={s.bar}>
        {Array.from({ length: BLOCKS }, (_, i) => (
          <View key={i} style={[s.block, { backgroundColor: i < filled ? color : colors.track }]} />
        ))}
      </View>
      <Text style={s.sub}>
        {sets} working set{sets === 1 ? '' : 's'} this session
        {sets > MAX_XP_SETS_PER_SESSION ? ` (XP counts the first ${MAX_XP_SETS_PER_SESSION})` : ''}
        {toNext != null ? ` · ${toNext} XP to LV ${progress.level + 1}` : ''}
      </Text>
    </View>
  );
}

const s = themedStyles(() => StyleSheet.create({
  wrap: {
    borderWidth: 2,
    borderColor: colors.borderBright,
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: 8,
  },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  gain: { fontFamily: fonts.pixelBold, fontSize: 22, letterSpacing: 1 },
  level: { fontFamily: fonts.pixel, fontSize: 12, color: colors.text },
  bar: { flexDirection: 'row', gap: 2, padding: 2, borderWidth: 2, borderColor: colors.borderBright },
  block: { flex: 1, height: 10 },
  sub: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted },
}));
