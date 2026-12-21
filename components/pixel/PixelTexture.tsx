import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import { pixel } from '@/lib/theme';

/**
 * A faint scanline or dither wash over a surface.
 *
 * One SVG with one repeating pattern, so it costs a single native view however
 * big the surface is. Grey only, and faint enough that text over it reads the
 * same. `pixel.texture` in lib/theme.ts switches every instance off at once.
 */
export function PixelTexture({
  kind = 'scanline',
  style,
}: {
  kind?: 'scanline' | 'dither';
  style?: ViewStyle;
}) {
  if (!pixel.texture) return null;
  const u = pixel.unit;
  return (
    <View style={[StyleSheet.absoluteFill, s.none, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          {kind === 'scanline' ? (
            <Pattern id="px" patternUnits="userSpaceOnUse" width={u} height={u * 2}>
              <Rect x={0} y={0} width={u} height={u / 2} fill={pixel.textureColor} />
            </Pattern>
          ) : (
            <Pattern id="px" patternUnits="userSpaceOnUse" width={u * 2} height={u * 2}>
              <Rect x={0} y={0} width={u / 2} height={u / 2} fill={pixel.textureColor} />
              <Rect x={u} y={u} width={u / 2} height={u / 2} fill={pixel.textureColor} />
            </Pattern>
          )}
        </Defs>
        <Rect
          x={0}
          y={0}
          width="100%"
          height="100%"
          fill="url(#px)"
          opacity={pixel.textureOpacity}
        />
      </Svg>
    </View>
  );
}

const s = StyleSheet.create({ none: { pointerEvents: 'none' } });
