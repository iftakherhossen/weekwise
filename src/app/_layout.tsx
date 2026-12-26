import "../../global.css";
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { useEffect } from 'react';
import { useColorScheme } from 'nativewind';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { ToastProvider } from '@/components/Toast';
import { loadLanguage } from '@/i18n/strings';
import { loadTheme } from '@/storage/settings';
import { setupNotificationHandler } from '@/utils/notifications';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const { colorScheme, setColorScheme } = useColorScheme();

  // App font — Nunito (Regular, SemiBold, Bold). The global.css base rule
  // puts Nunito_400Regular on every text element; the SemiBold/Bold cuts
  // are loaded here so they are available for headings and buttons.
  const [fontsLoaded] = useFonts({
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });

  // Restore the saved theme (light/dark) and language when the app starts.
  useEffect(() => {
    setupNotificationHandler();
    (async () => {
      const [savedTheme] = await Promise.all([loadTheme(), loadLanguage()]);
      if (savedTheme) setColorScheme(savedTheme);
    })();
  }, []);

  // Hold the splash screen until Nunito is loaded, so text never flashes
  // in the system font first.
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AnimatedSplashOverlay />
        <ToastProvider>
          <AppTabs />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
