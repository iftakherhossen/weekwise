import "../../global.css";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { useEffect, useState } from 'react';
import { useColorScheme } from 'nativewind';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import Onboarding from '@/components/Onboarding';
import { ToastProvider } from '@/components/Toast';
import { loadLanguage } from '@/i18n/strings';
import { loadProfile, loadTheme } from '@/storage/settings';
import { ensureWelcomeNotification } from '@/storage/notifications';
import { setupNotificationHandler } from '@/utils/notifications';

SplashScreen.preventAutoHideAsync();

// The root layout — providers, fonts, theme, splash and first-run
// onboarding. The navigator here is a Stack with one screen, which
// it picks up from the files in this folder: the (tabs) group (the
// four tabs with the custom tab bar). The task detail is a bottom-sheet
// modal (TaskDetailModal) opened from a task row, not a route — so the
// Stack holds only the tabs.
export default function RootLayout() {
  const { colorScheme, setColorScheme } = useColorScheme();
  // First-run onboarding: null while still checking, true when the user
  // has never set up the app (no profile saved yet), false otherwise.
  // Existing users never see it.
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean | null>(null);

  // App font — Nunito (Regular, SemiBold, Bold). The global.css base rule
  // puts Nunito_400Regular on every text element; the SemiBold/Bold cuts
  // are loaded here so they are available for headings and buttons.
  const [fontsLoaded] = useFonts({
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });

  // Restore the saved theme (light/dark/automatic) and language when the
  // app starts, and work out whether first-run onboarding is needed.
  // "automatic" is stored as the user's choice; NativeWind gets "system"
  // for it, so the app follows the phone's theme. With nothing saved yet
  // (fresh install) the default is Automatic — the app follows the phone.
  useEffect(() => {
    setupNotificationHandler();
    (async () => {
      const [savedTheme, , savedProfile] = await Promise.all([
        loadTheme(),
        loadLanguage(),
        loadProfile(),
      ]);
      if (savedTheme) setColorScheme(savedTheme === 'automatic' ? 'system' : savedTheme);
      else setColorScheme('system');
      setNeedsOnboarding(savedProfile === null);
      // Seed the welcome notification on first app open when the inbox is
      // still empty (existing users opening the app after the inbox was
      // added get it too; fresh installs get it when onboarding completes).
      await ensureWelcomeNotification();
    })();
  }, []);

  // Hold the splash screen until Nunito is loaded, so text never flashes
  // in the system font first. Also wait for the onboarding check, so a
  // fresh install never flashes the tabs first.
  if (!fontsLoaded || needsOnboarding === null) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AnimatedSplashOverlay />
        <ToastProvider>
          {needsOnboarding ? (
            <Onboarding onDone={() => setNeedsOnboarding(false)} />
          ) : (
            <Stack screenOptions={{ headerShown: false }} />
          )}
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
