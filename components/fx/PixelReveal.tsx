import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useFrames, useReduceMotion } from '@/lib/motion';

/** Opacity and drop per frame: four whole steps, like a sprite fading in. */
const STEPS: [number, number][] = [
  [0.25, 6],
  [0.5, 4],
  [0.75, 2],
  [1, 0],
];
const FRAME_MS = 40;

/**
 * Reveals its child in four hard steps over 160 ms, after `delay` frames —
 * a card dropping into place on a CRT rather than a smooth fade. Stagger a
 * list by giving each card a larger delay.
 *
 * Never blocks a tap: the child is mounted and touchable from the first
 * frame, only its look changes. Drawn in place with Reduce motion on.
 */
export function PixelReveal({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const still = useReduceMotion();
  const frame = useFrames(delay + STEPS.length, FRAME_MS, !still, false);
  const step = still ? STEPS.length - 1 : Math.max(0, frame - delay);
  const [opacity, drop] = STEPS[Math.min(step, STEPS.length - 1)];
  const done = still || step >= STEPS.length - 1;
  return (
    <View style={[style, done ? null : { opacity, transform: [{ translateY: drop }] }]}>{children}</View>
  );
}
