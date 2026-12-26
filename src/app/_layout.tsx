import "../../global.css";
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'nativewind';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { loadLanguage } from '@/i18n/strings';
import { loadTheme } from '@/storage/settings';
import { setupNotificationHandler } from '@/utils/notifications';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const { colorScheme, setColorScheme } = useColorScheme();

  // Restore the saved theme (light/dark) and language when the app starts.
  useEffect(() => {
    setupNotificationHandler();
    (async () => {
      const [savedTheme] = await Promise.all([loadTheme(), loadLanguage()]);
      if (savedTheme) setColorScheme(savedTheme);
    })();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );
}
