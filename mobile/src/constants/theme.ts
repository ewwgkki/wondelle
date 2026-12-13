/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

/**
 * Wondelle brand palette — sage green + warm gold + blush, matching the
 * "Elsie & Mi" brand mark (CLAUDE.md) rather than the earlier dusk-indigo
 * direction. `accent` is the primary interactive color (buttons, links,
 * active tab); `accentSecondary` is reserved for the favorited-heart state,
 * which reads better as blush than sage. Dark mode keeps a deep, cozy base
 * (still the "home" feel for low-light viewing) but lightens both accents
 * for contrast, same pattern as the light/dark accent split before it.
 */
export const Colors = {
  light: {
    text: '#3C3B33',
    background: '#FAF6EC',
    backgroundElement: '#F1ECDF',
    backgroundSelected: '#E7EEE3',
    textSecondary: '#918D7C',
    accent: '#8FA88A',
    accentSecondary: '#E3A7A2',
  },
  dark: {
    text: '#F3F0E6',
    background: '#20241F',
    backgroundElement: '#2B3129',
    backgroundSelected: '#3A4237',
    textSecondary: '#A8A895',
    accent: '#A8C29F',
    accentSecondary: '#E8B9B4',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * Fraunces (titles) + Manrope (body/UI) + Quicksand (dates/labels) — Quicksand
 * replaces the earlier IBM Plex Mono, which read as technical/code-like and
 * worked against the softer "小清新" direction. Registered under these family
 * names by the `useFonts()` call in the root layout — that must load before
 * any ThemedText renders, or these fall back to the platform default silently.
 */
export const Fonts = {
  serifSemiBold: 'Fraunces-SemiBold',
  serifMedium: 'Fraunces-Medium',
  sans: 'Manrope-Regular',
  sansMedium: 'Manrope-Medium',
  sansSemiBold: 'Manrope-SemiBold',
  mono: 'Quicksand-Medium',
  monoMedium: 'Quicksand-SemiBold',
  script: 'ElsieMiScript',
};

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

// Separate from Spacing so image corner radii can move independently of the
// padding/gap scale — they used to just reuse Spacing.three/four, which
// coupled "how round" to "how much padding" for no reason.
export const Radius = {
  thumb: 20,
  image: 32,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
