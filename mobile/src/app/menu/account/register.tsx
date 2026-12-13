import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { registerAccount } from '@/lib/supabase';

export default function RegisterScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const inputStyle = [
    styles.input,
    { borderColor: theme.backgroundSelected, color: theme.text, backgroundColor: theme.backgroundElement },
  ];

  const handleSubmit = async () => {
    if (password !== confirmPassword) {
      setFieldError(t('passwordMismatch'));
      return;
    }
    if (password.length < 6) {
      setFieldError(t('passwordTooShort'));
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      const { user } = await registerAccount(email.trim(), password);
      if (user?.is_anonymous === false) {
        // back, not replace — same double-back-press bug as login.tsx: the
        // Account screen that pushed us is still underneath and reacts to
        // the new session on its own.
        router.back();
      } else {
        Alert.alert(t('registrationNeedsConfirmationTitle'), t('registrationNeedsConfirmationMessage'));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('registrationFailedTitle'), message);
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
          {t('registerScreenTitle')}
        </ThemedText>

        <TextInput
          style={inputStyle}
          placeholder={t('emailPlaceholder')}
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={inputStyle}
          placeholder={t('passwordPlaceholder')}
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        <TextInput
          style={inputStyle}
          placeholder={t('confirmPasswordPlaceholder')}
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />

        {fieldError && <ThemedText themeColor="accent">{fieldError}</ThemedText>}

        <Pressable
          style={[styles.button, { backgroundColor: theme.accent }, submitting && styles.buttonBusy]}
          onPress={handleSubmit}
          disabled={submitting}>
          <ThemedText type="smallBold" style={{ color: theme.background }}>
            {submitting ? t('creatingAccount') : t('createAccountButton')}
          </ThemedText>
        </Pressable>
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
