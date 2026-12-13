import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { fetchLatestRelease, getErrorMessage, isNewerVersion, submitContactMessage, type AppRelease } from '@/lib/supabase';

const currentVersion = Constants.expoConfig?.version ?? '1.0.0';
// The OTA bundle currently running, not the native app version above — the
// app version only changes on a real EAS Build; this changes on every OTA
// push, which is otherwise invisible from inside the app (there's no UI
// showing whether an OTA check has actually run since the app was last
// fully closed). Compare this against the platform-specific ID reported
// after each `eas update` push (the "Android update ID" / "iOS update ID"
// line, NOT the "Update group ID" that groups both platforms together) —
// that's the definitive way to tell whether a push has actually been
// picked up on this device, without guessing based on symptoms.
const otaUpdateId = Updates.updateId;

export default function AboutScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useLanguage();
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [latestRelease, setLatestRelease] = useState<AppRelease | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactStatus, setContactStatus] = useState<{ kind: 'ok' | 'error'; message?: string } | null>(null);

  const platform = Platform.OS === 'ios' ? 'ios' : 'android';

  const submitContact = useCallback(async () => {
    const trimmed = contactMessage.trim();
    if (!trimmed || contactSubmitting) return;
    setContactSubmitting(true);
    setContactStatus(null);
    try {
      await submitContactMessage(trimmed);
      setContactMessage('');
      setContactStatus({ kind: 'ok' });
    } catch (err) {
      setContactStatus({ kind: 'error', message: getErrorMessage(err) });
    } finally {
      setContactSubmitting(false);
    }
  }, [contactMessage, contactSubmitting]);

  const checkForUpdate = useCallback(async () => {
    setChecking(true);
    setCheckError(null);
    try {
      const release = await fetchLatestRelease(platform);
      setLatestRelease(release);
      setChecked(true);
    } catch (err) {
      setCheckError(getErrorMessage(err));
    } finally {
      setChecking(false);
    }
  }, [platform]);

  const hasUpdate = !!latestRelease && isNewerVersion(currentVersion, latestRelease.version);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText type="link">{t('back')}</ThemedText>
        </Pressable>

        <ThemedText type="subtitle" style={styles.heading}>
          {t('about')}
        </ThemedText>

        <ThemedText themeColor="textSecondary">
          {t('version')} {currentVersion}
        </ThemedText>
        <ThemedText themeColor="textSecondary" type="code">
          OTA: {otaUpdateId ? otaUpdateId.slice(0, 8) : 'embedded (no OTA yet)'}
        </ThemedText>

        <Pressable
          style={[styles.button, { backgroundColor: theme.backgroundElement }, checking && styles.buttonBusy]}
          onPress={checkForUpdate}
          disabled={checking}>
          <ThemedText type="smallBold">{checking ? t('checkingForUpdate') : t('checkForUpdate')}</ThemedText>
        </Pressable>

        {checkError && <ThemedText themeColor="accent">{checkError}</ThemedText>}

        {checked && !checkError && !hasUpdate && <ThemedText themeColor="textSecondary">{t('upToDate')}</ThemedText>}

        {checked && !checkError && hasUpdate && latestRelease && (
          <ThemedView style={styles.updateBox}>
            <ThemedText type="smallBold">
              {t('updateAvailable')} (v{latestRelease.version})
            </ThemedText>
            {latestRelease.release_notes && (
              <ThemedText themeColor="textSecondary">{latestRelease.release_notes}</ThemedText>
            )}
            {latestRelease.apk_url && (
              <Pressable
                style={[styles.button, { backgroundColor: theme.accent }]}
                onPress={() => Linking.openURL(latestRelease.apk_url!)}>
                <ThemedText type="smallBold" style={{ color: theme.background }}>
                  {t('download')}
                </ThemedText>
              </Pressable>
            )}
          </ThemedView>
        )}

        <ThemedView style={styles.contactBox}>
          <ThemedText type="smallBold">{t('contactTitle')}</ThemedText>
          <TextInput
            style={[
              styles.contactInput,
              { borderColor: theme.backgroundSelected, color: theme.text, backgroundColor: theme.backgroundElement },
            ]}
            placeholder={t('contactPlaceholder')}
            placeholderTextColor={theme.textSecondary}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={contactMessage}
            onChangeText={(text) => {
              setContactMessage(text);
              if (contactStatus) setContactStatus(null);
            }}
          />
          <Pressable
            style={[
              styles.button,
              { backgroundColor: theme.backgroundElement },
              (contactSubmitting || !contactMessage.trim()) && styles.buttonBusy,
            ]}
            onPress={submitContact}
            disabled={contactSubmitting || !contactMessage.trim()}>
            <ThemedText type="smallBold">{t('contactSubmitButton')}</ThemedText>
          </Pressable>
          {contactStatus?.kind === 'ok' && (
            <ThemedText themeColor="textSecondary">{t('contactSuccessMessage')}</ThemedText>
          )}
          {contactStatus?.kind === 'error' && (
            <ThemedText themeColor="accent">
              {t('contactFailedMessage')}
              {contactStatus.message}
            </ThemedText>
          )}
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  heading: {
    marginTop: Spacing.two,
  },
  button: {
    paddingVertical: Spacing.three,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  buttonBusy: {
    opacity: 0.6,
  },
  updateBox: {
    gap: Spacing.two,
  },
  contactBox: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  contactInput: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
    minHeight: 96,
  },
});
