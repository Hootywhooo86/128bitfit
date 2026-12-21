import React from 'react';
import { PixelRatio } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/lib/theme';
import { ICON_GRID, iconPath, type IconName } from '@/lib/pixel-icons';

/**
 * One icon from the pixel set (lib/pixel-icons.ts), in one colour.
 *
 * react-native-svg has no `shapeRendering="crispEdges"` on native, so crisp
 * edges come from two things instead: the whole bitmap is one path (no seams
 * between neighbouring rects, the problem PixelSprite works around), and the
 * drawn size is snapped so each bitmap pixel covers a whole number of device
 * pixels — 16pt on a 2.75× screen is 44 device pixels, rounded to 4 per
 * cell (48), so every edge lands on a pixel boundary and nothing is blended.
 *
 * Colour defaults to the theme text colour. Pass the accent for an active
 * state; never a heat colour — those mean data.
 */
export function PixelIcon({
  name,
  size = 16,
  color,
  label,
}: {
  name: IconName;
  /** Target size in points; snapped to whole device pixels per cell. */
  size?: number;
  color?: string;
  /** Accessibility label. Omit when the icon sits beside text that says the same. */
  label?: string;
}) {
  const ratio = PixelRatio.get();
  const cellDevicePx = Math.max(1, Math.round((size * ratio) / ICON_GRID));
  const drawn = (cellDevicePx * ICON_GRID) / ratio;
  return (
    <Svg
      width={drawn}
      height={drawn}
      viewBox={`0 0 ${ICON_GRID} ${ICON_GRID}`}
      accessible={label != null}
      accessibilityLabel={label}
    >
      <Path d={iconPath(name)} fill={color ?? colors.text} />
    </Svg>
  );
}
