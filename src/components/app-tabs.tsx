import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'nativewind';

import { t, useLanguage } from '@/i18n/strings';
import { Colors } from '@/constants/theme';

export default function AppTabs() {
  const { colorScheme } = useColorScheme();
  const lang = useLanguage();
  const colors = Colors[colorScheme === 'dark' ? 'dark' : 'light'];

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t(lang, 'week')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="lists">
        <NativeTabs.Trigger.Label>{t(lang, 'lists')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="rules">
        <NativeTabs.Trigger.Label>{t(lang, 'rules')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>{t(lang, 'profile')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
