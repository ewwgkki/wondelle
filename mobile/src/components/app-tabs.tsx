import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { useLanguage } from '@/lib/i18n';

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'unspecified' ? 'light' : scheme];
  const { t } = useLanguage();

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundSelected}
      labelStyle={{ selected: { color: colors.accent } }}>
      {/*
        Custom thin-line icons (Direction A from the icon-style comparison,
        2026-09-12) replace the system SF Symbols / Material Icons that were
        here before — those read as generic and didn't match the Elsie & Mi
        brand at all. One shape per tab (no filled "selected" variant, unlike
        the old sf house/house.fill pairs): renderingMode="template" tints
        the same outline via indicatorColor/labelStyle's selected color, so
        the pill + tint alone carries the selected state, matching the
        approved mockup.
      */}
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('today')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/today.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="archive">
        <NativeTabs.Trigger.Label>{t('archive')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/archive.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="favorites">
        <NativeTabs.Trigger.Label>{t('favorites')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/favorites.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
