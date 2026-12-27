import AsyncStorage from "@react-native-async-storage/async-storage";

export const THEME_KEY = "weekwise.theme";
export const LANGUAGE_KEY = "weekwise.language";
export const PROFILE_KEY = "weekwise.profile.v1";

export type ThemeChoice = "light" | "dark" | "automatic";
export type Language = "en" | "bn" | "fi";
export type StartDay = "mon" | "sun" | "sat";
export type WeekendOption = "sat-sun" | "fri-sat" | "fri" | "custom";
export type NotifType = "random" | "priority";

export interface ProfileSettings {
  fullName: string;
  nickname: string;
  birthday: string;
  startDay: StartDay;
  weekend: WeekendOption;
  // Days of the custom weekend, as JS getDay() numbers (0 = Sunday ..
  // 6 = Saturday). Only used when weekend is "custom".
  weekendCustomDays?: number[];
  notifCount: number;
  notifType: NotifType;
  meetingReminders: boolean;
  meetingMinutesBefore: number;
  // The timer alarm tone the Focus timer plays when a timer finishes:
  // "default" is the original beep (timer-done.wav), "tone-01" ..
  // "tone-10" are the bundled tones in assets/sounds/. The default tone
  // is "tone-01" (Classic alarm).
  timerSound: string;
  // The timer sound on/off toggle (Settings → Timer sound). When off, the
  // timer plays no tone when it finishes — the notification + vibration
  // still fire as the alert.
  timerSoundOn: boolean;
  // The notification sound for reminders and the timer-finished alert:
  // one of the bundled tones ("default" is the original beep,
  // "tone-01" .. "tone-10"). Only takes effect in a development build —
  // in Expo Go the phone's default notification sound plays instead.
  notificationSound: string;
  backupGoogle: boolean;
  backupIcloud: boolean;
  // ISO country code (e.g. "BD", "FI"), or "" when not set yet. Picking a
  // country sets startDay + weekend from it; the manual pickers can still
  // override afterwards.
  country: string;
}

export const DEFAULT_PROFILE: ProfileSettings = {
  fullName: "",
  nickname: "",
  birthday: "",
  startDay: "mon",
  weekend: "sat-sun",
  weekendCustomDays: [6, 0],
  notifCount: 2,
  notifType: "random",
  meetingReminders: true,
  meetingMinutesBefore: 10,
  timerSound: "tone-01",
  timerSoundOn: true,
  notificationSound: "tone-06",
  backupGoogle: false,
  backupIcloud: false,
  country: "",
};

export async function loadTheme(): Promise<ThemeChoice | null> {
  try {
    const raw = await AsyncStorage.getItem(THEME_KEY);
    return raw === "light" || raw === "dark" || raw === "automatic" ? raw : null;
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

export async function saveProfile(profile: ProfileSettings): Promise<boolean> {
  try {
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    // A failed save is reported to the caller so it can show an error.
    return false;
  }
}
