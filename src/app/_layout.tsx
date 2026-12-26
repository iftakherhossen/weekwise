import "../../global.css";
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'nativewind';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { loadTheme } from '@/storage/settings';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const { colorScheme, setColorScheme } = useColorScheme();

  // Restore the saved theme (light/dark) when the app starts.
  useEffect(() => {
    (async () => {
      const saved = await loadTheme();
      if (saved) setColorScheme(saved);
    })();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );
}
