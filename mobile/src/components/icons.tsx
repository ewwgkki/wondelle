import { Image } from 'react-native';

/**
 * Direction A (thin line) icon set from the icon-style comparison,
 * 2026-09-12 — replaces the Unicode glyphs (⬇︎ / ♥ / ♡) that stood in for
 * real icons on the wallpaper detail page.
 *
 * 2026-09-13: rebuilt on plain <Image style={{tintColor}}> instead of
 * react-native-svg, after a real-device crash report (every wallpaper
 * detail page crashing/white-screening) pointed at react-native-svg as the
 * newest native module in the crash path — the same tintColor technique
 * already works for the tab bar icons, and needs no native module at all.
 */

type IconProps = {
  size?: number;
  color: string;
  opacity?: number;
};

export function DownloadIcon({ size = 24, color, opacity = 1 }: IconProps) {
  return (
    <Image
      source={require('@/assets/images/actionIcons/download.png')}
      style={{ width: size, height: size, tintColor: color, opacity }}
      resizeMode="contain"
    />
  );
}

export function HeartIcon({ size = 24, color, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <Image
      source={
        filled
          ? require('@/assets/images/actionIcons/heart-filled.png')
          : require('@/assets/images/actionIcons/heart-outline.png')
      }
      style={{ width: size, height: size, tintColor: color }}
      resizeMode="contain"
    />
  );
}

// Thin-line thumbs-up for likes — deliberately not a heart, which already
// means "favorite" (2026-11-10). Same 24-unit / 1.6-stroke drawing as the
// rest of the set, rasterized to actionIcons/thumb-*.png.
export function ThumbIcon({ size = 24, color, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <Image
      source={
        filled
          ? require('@/assets/images/actionIcons/thumb-filled.png')
          : require('@/assets/images/actionIcons/thumb-outline.png')
      }
      style={{ width: size, height: size, tintColor: color }}
      resizeMode="contain"
    />
  );
}

export function ShareIcon({ size = 24, color, opacity = 1 }: IconProps) {
  return (
    <Image
      source={require('@/assets/images/actionIcons/share.png')}
      style={{ width: size, height: size, tintColor: color, opacity }}
      resizeMode="contain"
    />
  );
}
