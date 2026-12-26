import AsyncStorage from "@react-native-async-storage/async-storage";

const THEME_KEY = "weekwise.theme";

export type ThemeChoice = "light" | "dark";

export async function loadTheme(): Promise<ThemeChoice | null> {
  try {
    const raw = await AsyncStorage.getItem(THEME_KEY);
    return raw === "light" || raw === "dark" ? raw : null;
  } catch {
    return null;
  }
}

export async function saveTheme(theme: ThemeChoice): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore — the theme just won't be remembered.
  }
}
