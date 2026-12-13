import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { loginWithPassword } from '@/lib/supabase';

export default function LoginScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const inputStyle = [
    styles.input,
    { borderColor: theme.backgroundSelected, color: theme.text, backgroundColor: theme.backgroundElement },
  ];

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await loginWithPassword(email.trim(), password);
      // back, not replace: Login was pushed on top of the Account screen, and
      // useAuthSession there already reacts live to the new session. replace()
      // stacked a second Account screen on top of the first, so getting back
      // to the Menu took two back-presses.
      router.back();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('loginFailedTitle'), message);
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
          {t('loginScreenTitle')}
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

        <Link href="/menu/account/forgot-password" asChild>
          <Pressable hitSlop={12}>
            <ThemedText type="link">{t('forgotPasswordLink')}</ThemedText>
          </Pressable>
        </Link>

        <Pressable
          style={[styles.button, { backgroundColor: theme.accent }, submitting && styles.buttonBusy]}
          onPress={handleSubmit}
          disabled={submitting}>
          <ThemedText type="smallBold" style={{ color: theme.background }}>
            {submitting ? t('loggingIn') : t('loginButton')}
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
