import { Fraunces_500Medium, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold } from '@expo-google-fonts/manrope';
import { Quicksand_500Medium, Quicksand_600SemiBold } from '@expo-google-fonts/quicksand';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { Dimensions, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { initAds } from '@/lib/ads';
import { LanguageProvider } from '@/lib/i18n';
import { ensureAnonymousSession } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts({
    'Fraunces-SemiBold': Fraunces_600SemiBold,
    'Fraunces-Medium': Fraunces_500Medium,
    'Manrope-Regular': Manrope_400Regular,
    'Manrope-Medium': Manrope_500Medium,
    'Manrope-SemiBold': Manrope_600SemiBold,
    'Quicksand-Medium': Quicksand_500Medium,
    'Quicksand-SemiBold': Quicksand_600SemiBold,
    // Share poster's handwritten date only — Kai's own lettering, built
    // from his specimen sheet by scripts/elsiemi-font.
    ElsieMiScript: require('@/assets/fonts/ElsieMiScript.otf'),
  });
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    ensureAnonymousSession().catch((error) => {
      console.warn('Anonymous sign-in failed — favorites will not work until this is fixed:', error);
    });
  }, []);

  // Initializes the Google Mobile Ads SDK once at app startup. Kept as its
  // own effect, separate from the anonymous-session one above — unrelated
  // concerns, and initAds() already swallows its own errors so a failure
  // here can't affect (or be affected by) the session effect.
  useEffect(() => {
    initAds();
  }, []);

  // Portrait-lock phones in code instead of in the manifest. A manifest-level
  // screenOrientation is what Google Play flags: Android 16 ignores
  // orientation/resizability restrictions on large screens (tablets, unfolded
  // foldables, 600dp+), so the app must not depend on them there — those
  // screens rotate freely (layouts already cap content at MaxContentWidth and
  // center it). Phones keep the portrait-only experience.
  // The module is required lazily inside try/catch: it is a native module, so
  // an OTA JS update delivered to an older build that doesn't include it must
  // skip this quietly rather than crash at import time.
  useEffect(() => {
    const { width, height } = Dimensions.get('screen');
    if (Math.min(width, height) >= 600) return;
    try {
      const ScreenOrientation = require('expo-screen-orientation') as typeof import('expo-screen-orientation');
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    } catch (error) {
      console.warn('Screen orientation lock unavailable:', error);
    }
  }, []);

  // OTA-checks for a new JS bundle on every launch (not just native/APK
  // updates, which is what the About screen's "check for update" button is
  // for) — reloads immediately once fetched so a fix shows up the very next
  // time the app is opened, not two opens later (Updates' own default
  // behavior otherwise: download now, use it starting next launch after
  // that). isEnabled is false in Expo Go / a dev client, where this API
  // isn't meaningful.
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    (async () => {
      try {
        const result = await Updates.checkForUpdateAsync();
        if (result.isAvailable) {
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
        }
      } catch (error) {
        console.warn('OTA update check failed:', error);
      }
    })();
  }, []);

  // Keep the native splash screen up (never call hideAsync) until the brand
  // fonts are loaded — otherwise text flashes in a fallback font first.
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <LanguageProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          {/*
            Without this, the status bar icons (clock, battery, notifications)
            default to a style that doesn't track the app's own light/dark
            theme — on the dark theme they render dark-on-dark and become
            unreadable. Match colorScheme directly rather than "auto" so this
            stays in lockstep with the same signal Colors/ThemeProvider use.
          */}
          <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
          <AnimatedSplashOverlay />
          <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="wallpaper/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="menu" options={{ headerShown: false }} />
          </Stack>
        </ThemeProvider>
      </LanguageProvider>
    </GestureHandlerRootView>
  );
}
