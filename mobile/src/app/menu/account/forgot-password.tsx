import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { requestPasswordReset } from '@/lib/supabase';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('somethingWrongTitle'), message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText type="link">{t('back')}</ThemedText>
        </Pressable>

        <ThemedText type="subtitle" style={styles.heading}>
          {t('resetPasswordScreenTitle')}
        </ThemedText>

        {sent ? (
          <ThemedText themeColor="textSecondary">
            {t('resetLinkSentMessage')}
          </ThemedText>
        ) : (
          <>
            <TextInput
              style={[
                styles.input,
                { borderColor: theme.backgroundSelected, color: theme.text, backgroundColor: theme.backgroundElement },
              ]}
              placeholder={t('emailPlaceholder')}
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <Pressable
              style={[styles.button, { backgroundColor: theme.accent }, submitting && styles.buttonBusy]}
              onPress={handleSubmit}
              disabled={submitting}>
              <ThemedText type="smallBold" style={{ color: theme.background }}>
                {submitting ? t('sendingResetLink') : t('sendResetLinkButton')}
              </ThemedText>
            </Pressable>
          </>
        )}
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
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
  },
  button: {
    paddingVertical: Spacing.three,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  buttonBusy: {
    opacity: 0.6,
  },
});
