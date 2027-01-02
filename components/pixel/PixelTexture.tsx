import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import { isCrawler } from '@/lib/look';
import { pixel } from '@/lib/theme';

/**
 * A faint scanline or dither wash over a surface.
 *
 * One SVG with one repeating pattern, so it costs a single native view however
 * big the surface is. Grey only, and faint enough that text over it reads the
 * same. In the Crawler style the scanlines become courses of stone blocks.
 * `pixel.texture` in lib/theme.ts switches every instance off at once.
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
  const bricks = kind === 'scanline' && isCrawler();
  const id = bricks ? 'px-bricks' : `px-${kind}`;
  return (
    <View style={[StyleSheet.absoluteFill, s.none, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          {bricks ? (
            <Pattern id={id} patternUnits="userSpaceOnUse" width={44} height={28}>
              <Path d="M0 12h44v2h-44zM0 26h44v2h-44zM14 0h2v12h-2zM36 14h2v12h-2z" fill="#000000" />
              <Path d="M0 14h36v1h-36zM38 14h6v1h-6zM0 0h14v1h-14zM16 0h28v1h-28zM26 6h4v1h-4zM6 20h3v1h-3z" fill={pixel.textureColor} opacity={0.22} />
            </Pattern>
          ) : kind === 'scanline' ? (
            <Pattern id={id} patternUnits="userSpaceOnUse" width={u} height={u * 2}>
              <Rect x={0} y={0} width={u} height={u / 2} fill={pixel.textureColor} />
            </Pattern>
          ) : (
            <Pattern id={id} patternUnits="userSpaceOnUse" width={u * 2} height={u * 2}>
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
          fill={`url(#${id})`}
          opacity={bricks ? 0.38 : pixel.textureOpacity}
        />
      </Svg>
    </View>
  );
}

const s = StyleSheet.create({ none: { pointerEvents: 'none' } });
