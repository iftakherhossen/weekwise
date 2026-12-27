/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from 'nativewind';

// One source of truth for the theme: NativeWind's useColorScheme.
//
// It used to read `useColorScheme()` from 'react-native' (via
// hooks/use-color-scheme), which follows the SYSTEM scheme and ignores
// the appearance the user picked in Settings. So picking Dark only
// changed the things that read NativeWind's scheme directly (placeholder
// colours, the dropdown label), while everything using useTheme() —
// ThemedView / ThemedText — stayed on the system theme.
//
// NativeWind's useColorScheme returns the RESOLVED effective scheme
// ('light' | 'dark'): the user's saved choice, or the system scheme when
// the choice is Automatic ('system'). That is the same scheme the
// `dark:` classes resolve against, so ThemedView / ThemedText now follow
// the user's choice, including Automatic.
export function useTheme() {
  const { colorScheme } = useColorScheme();
  const theme = colorScheme === 'dark' ? 'dark' : 'light';

  return Colors[theme];
}
