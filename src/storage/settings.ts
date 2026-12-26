import AsyncStorage from "@react-native-async-storage/async-storage";

const THEME_KEY = "weekwise.theme";
const LANGUAGE_KEY = "weekwise.language";
export const PROFILE_KEY = "weekwise.profile.v1";

export type ThemeChoice = "light" | "dark";
export type Language = "en" | "bn" | "fi";
export type StartDay = "mon" | "sun";
export type NotifType = "random" | "priority";

export interface ProfileSettings {
  fullName: string;
  nickname: string;
  birthday: string;
  startDay: StartDay;
  notifCount: number;
  notifType: NotifType;
  meetingReminders: boolean;
  meetingMinutesBefore: 5 | 10;
  backupGoogle: boolean;
  backupIcloud: boolean;
}

export const DEFAULT_PROFILE: ProfileSettings = {
  fullName: "",
  nickname: "",
  birthday: "",
  startDay: "mon",
  notifCount: 2,
  notifType: "random",
  meetingReminders: true,
  meetingMinutesBefore: 10,
  backupGoogle: false,
  backupIcloud: false,
};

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

export async function loadLanguageSetting(): Promise<Language | null> {
  try {
    const raw = await AsyncStorage.getItem(LANGUAGE_KEY);
    return raw === "en" || raw === "bn" || raw === "fi" ? raw : null;
  } catch {
    return null;
  }
}

export async function saveLanguageSetting(lang: Language): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, lang);
  } catch {
    // Ignore — the language just won't be remembered.
  }
}

export async function loadProfile(): Promise<ProfileSettings | null> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as ProfileSettings) : null;
  } catch {
    return null;
  }
}

export async function saveProfile(profile: ProfileSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore — the profile just won't persist.
  }
}
