import { Link, useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuthSession } from '@/hooks/use-auth-session';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';

export default function MenuScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useLanguage();
  const { session, isAnonymous } = useAuthSession();
  const rowStyle = StyleSheet.flatten([styles.row, { backgroundColor: theme.backgroundElement }]);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText type="link">{t('back')}</ThemedText>
        </Pressable>

        <ThemedText type="subtitle" style={styles.heading}>
          {t('menu')}
        </ThemedText>

        {!isAnonymous && session?.user.email && (
          <ThemedText themeColor="textSecondary">
            {t('welcomeBack')}, {session.user.email}
          </ThemedText>
        )}

        <Link href="/menu/account" asChild>
          <Pressable style={rowStyle}>
            <ThemedText type="default">{t('account')}</ThemedText>
          </Pressable>
        </Link>

        <Link href="/menu/unlock" asChild>
          <Pressable style={rowStyle}>
            <ThemedText type="default">{t('unlockScreenTitle')}</ThemedText>
          </Pressable>
        </Link>

        <Link href="/menu/settings" asChild>
          <Pressable style={rowStyle}>
            <ThemedText type="default">{t('settings')}</ThemedText>
          </Pressable>
        </Link>

        <Link href="/menu/about" asChild>
          <Pressable style={rowStyle}>
            <ThemedText type="default">{t('about')}</ThemedText>
          </Pressable>
        </Link>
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
  row: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
  },
});
