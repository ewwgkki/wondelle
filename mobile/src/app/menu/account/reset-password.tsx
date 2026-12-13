import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { confirmPasswordReset } from '@/lib/supabase';

export default function ResetPasswordScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { t } = useLanguage();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const inputStyle = [
    styles.input,
    { borderColor: theme.backgroundSelected, color: theme.text, backgroundColor: theme.backgroundElement },
  ];

  const handleSubmit = async () => {
    if (!code) {
      setFieldError(t('resetLinkInvalidError'));
      return;
    }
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
      await confirmPasswordReset(code, password);
      Alert.alert(t('passwordUpdatedTitle'), t('passwordUpdatedMessage'));
      router.replace('/menu/account');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('resetPasswordFailedTitle'), message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <ThemedText type="subtitle" style={styles.heading}>
          {t('setNewPasswordScreenTitle')}
        </ThemedText>

        <TextInput
          style={inputStyle}
          placeholder={t('newPasswordPlaceholder')}
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        <TextInput
          style={inputStyle}
          placeholder={t('confirmNewPasswordPlaceholder')}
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
            {submitting ? t('savingNewPassword') : t('saveNewPasswordButton')}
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
