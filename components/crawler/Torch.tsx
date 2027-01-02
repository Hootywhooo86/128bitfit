import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useAccent } from '@/lib/accent';
import { useFrames, useReduceMotion } from '@/lib/motion';
import { shade } from '@/lib/theme';

/**
 * A wall torch burning in the accent colour. Two frames, flipped rather than
 * tweened; still with Reduce motion on. `right` turns the bracket to face in.
 */
export function Torch({ height, right = false }: { height: number; right?: boolean }) {
  const accent = useAccent();
  const still = useReduceMotion();
  const flip = useFrames(2, 260, !still) === 1;
  const h = height * 0.62;
  const w = h * (164 / 284);
  const fh = height * 0.52;
  const fw = fh * (125 / 269);
  const flame = { width: fw, height: fh };
  return (
    <View
      style={[{ width: w, height }, right && styles.mirror]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={require('@/assets/crawler/torch.png')} style={[styles.holder, { width: w, height: h }]} />
      <View style={[styles.fire, flame, { left: w * 0.65 - fw / 2 }, flip && styles.mirror]}>
        <Image source={require('@/assets/crawler/flame.png')} style={[StyleSheet.absoluteFill, flame]} tintColor={shade(accent, 0.2)} />
        <Image source={require('@/assets/crawler/flame-core.png')} style={[StyleSheet.absoluteFill, flame]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mirror: { transform: [{ scaleX: -1 }] },
  holder: { position: 'absolute', left: 0, bottom: 0 },
  fire: { position: 'absolute', top: 0 },
});
