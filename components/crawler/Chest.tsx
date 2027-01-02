import React from 'react';
import { Image } from 'react-native';
import { useFrames, useReduceMotion } from '@/lib/motion';

/** A chest that opens: shut, a rattle, then the lid is up. Starts open with Reduce motion on. */
export function Chest({ height }: { height: number }) {
  const still = useReduceMotion();
  const frame = useFrames(7, 110, !still, false);
  const open = still || frame >= 6;
  const shake = !open && frame > 1 ? (frame % 2 ? 2 : -2) : 0;
  const scale = height / 289;
  return open ? (
    <Image source={require('@/assets/crawler/chest-open.png')} style={{ width: 230 * scale, height }} />
  ) : (
    <Image
      source={require('@/assets/crawler/chest.png')}
      style={{ width: 241 * scale, height: 210 * scale, marginTop: 79 * scale, transform: [{ translateX: shake }] }}
    />
  );
}
