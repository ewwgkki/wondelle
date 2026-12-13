import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage, type TranslationKey } from '@/lib/i18n';

const LANGUAGE_OPTIONS: { value: 'system' | 'en' | 'zh'; labelKey: Exclude<TranslationKey, 'unlockConfirmMessage' | 'unlockStatusUsed'> }[] = [
  { value: 'system', labelKey: 'languageSystem' },
  { value: 'en', labelKey: 'languageEnglish' },
  { value: 'zh', labelKey: 'languageChinese' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t, preference, setPreference } = useLanguage();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText type="link">{t('back')}</ThemedText>
        </Pressable>

        <ThemedText type="subtitle" style={styles.heading}>
          {t('settings')}
        </ThemedText>

        <ThemedText type="smallBold" themeColor="textSecondary">
          {t('language')}
        </ThemedText>

        <ThemedView style={styles.options}>
          {LANGUAGE_OPTIONS.map((option) => {
            const selected = preference === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setPreference(option.value)}
                style={[
                  styles.option,
                  { backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement },
                ]}>
                <ThemedText type="default">{t(option.labelKey)}</ThemedText>
                {selected && <ThemedText style={{ color: theme.accent }}>✓</ThemedText>}
              </Pressable>
            );
          })}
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
  options: {
    gap: Spacing.two,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
  },
});
