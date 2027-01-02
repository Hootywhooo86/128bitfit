import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { InteractionManager, PixelRatio, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Move } from '@/lib/exercise-moves/moves';
import { moveDrawn, type MoveFrames, type MovePaint } from '@/lib/exercise-moves/paint';
import { FRAME_MS, playOrder } from '@/lib/exercise-moves/play';
import type { Worn } from '@/lib/game/gear';
import { useGear } from '@/lib/gear';
import { wornKey } from '@/lib/muscle-figure/dress';
import { useReduceMotion } from '@/lib/motion';

/**
 * Our muscle man doing an exercise.
 *
 * Every frame is drawn once and stacked; playing only changes which one shows,
 * so the loop costs almost nothing while sets are being logged. Frames are
 * added one at a time after the screen has settled. It stops when the screen is
 * covered, and Reduce motion shows a still.
 */
export function ExerciseMove({
  move,
  paint,
  width,
  paused = false,
  end = false,
}: {
  move: Move;
  paint: MovePaint;
  /** Roughly how wide, in points. */
  width: number;
  paused?: boolean;
  /** While still, shows the far end of the rep instead of the start. */
  end?: boolean;
}) {
  const [data, setData] = useState<MoveFrames | null>(null);
  const [ready, setReady] = useState(0);
  const [tick, setTick] = useState(0);
  const [focused, setFocused] = useState(true);
  const still = useReduceMotion();
  const worn = useGear();

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setData(move.load());
      setReady(1);
    });
    return () => task.cancel();
  }, [move]);

  const count = data?.frames.length ?? 0;
  useEffect(() => {
    if (!count || ready >= count) return;
    const t = setTimeout(() => setReady((n) => n + 1), 40);
    return () => clearTimeout(t);
  }, [count, ready]);

  const order = useMemo(() => playOrder(count, !!move.loop), [count, move]);
  const playing = count > 0 && ready >= count && focused && !still && !paused;
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setTick((n) => n + 1), FRAME_MS);
    return () => clearInterval(t);
  }, [playing]);

  const ratio = PixelRatio.get();
  const cell = Math.max(1, Math.round((width * ratio) / MOVE_W)) / ratio;
  const size = { width: MOVE_W * cell, height: MOVE_H * cell };
  const want = still ? (end ? count - 1 : 0) : count ? order[tick % order.length] : 0;
  const shown = Math.min(want, Math.max(ready - 1, 0));

  return (
    <View style={[styles.box, size]} accessible accessibilityRole="image" accessibilityLabel={`${move.title}, shown by the muscle man`}>
      {data
        ? data.frames.slice(0, ready).map((_, i) => (
            <View key={i} style={[StyleSheet.absoluteFill, i === shown ? null : styles.hidden]}>
              <Frame id={move.id} data={data} frame={i} paint={paint} cell={cell} worn={worn} />
            </View>
          ))
        : null}
    </View>
  );
}

/** Every animation is baked at this size. */
export const MOVE_W = 176;
export const MOVE_H = 168;

const Frame = React.memo(
  function Frame({ id, data, frame, paint, cell, worn }: { id: string; data: MoveFrames; frame: number; paint: MovePaint; cell: number; worn: Worn }) {
    const { paths, width, height, pad } = moveDrawn(id, data, frame, paint, worn);
    // A hat may reach past the frame: drawn over the edge, so nothing else moves.
    return (
      <Svg width={width * cell} height={height * cell} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', left: -pad * cell, top: -pad * cell }}>
        {paths.map((p) => (
          <Path key={p.colour} d={p.d} fill={p.colour} />
        ))}
      </Svg>
    );
  },
  (a, b) =>
    a.data === b.data && a.frame === b.frame && a.cell === b.cell && a.paint.key === b.paint.key && wornKey(a.worn) === wornKey(b.worn)
);

const styles = StyleSheet.create({
  box: { alignSelf: 'center', pointerEvents: 'none' },
  hidden: { opacity: 0 },
});
