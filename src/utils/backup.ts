import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { LISTS_KEY } from "../storage/lists";
import { RULES_KEY } from "../storage/rules";
import { PROFILE_KEY } from "../storage/settings";
import { TASKS_KEY } from "../storage/tasks";
import { CURRENT_WEEK_KEY, HISTORY_KEY } from "../storage/weekHistory";
import { ARCHIVE_KEY } from "../storage/weekArchive";

// One file holds the whole app: tasks, lists, rules, profile, and the
// history of past weeks — so a restore brings back everything, including
// weeks that are already over. Past weeks are never left out of a backup.
export const BACKUP_FILE_NAME = "weekwise-backup.json";
const LAST_BACKUP_KEY = "weekwise.lastBackupAt.v1";
const THEME_KEY = "weekwise.theme";

export interface BackupData {
  app: "weekwise";
  version: 1;
  exportedAt: string;
  tasks: unknown;
  rules: unknown;
  lists: unknown;
  profile: unknown;
  history: unknown;
  currentWeek: unknown;
  archive: unknown;
  theme: unknown;
}

const parseOrNull = (raw: string | null): unknown => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export async function buildBackupData(): Promise<BackupData> {
  const entries = await AsyncStorage.multiGet([
    TASKS_KEY,
    RULES_KEY,
    LISTS_KEY,
    PROFILE_KEY,
    HISTORY_KEY,
    CURRENT_WEEK_KEY,
    ARCHIVE_KEY,
    THEME_KEY,
  ]);
  const byKey = Object.fromEntries(entries);
  return {
    app: "weekwise",
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks: parseOrNull(byKey[TASKS_KEY]),
    rules: parseOrNull(byKey[RULES_KEY]),
    lists: parseOrNull(byKey[LISTS_KEY]),
    profile: parseOrNull(byKey[PROFILE_KEY]),
    history: parseOrNull(byKey[HISTORY_KEY]),
    currentWeek: parseOrNull(byKey[CURRENT_WEEK_KEY]),
    archive: parseOrNull(byKey[ARCHIVE_KEY]),
    theme: parseOrNull(byKey[THEME_KEY]),
  };
}

export function isBackupData(data: unknown): data is BackupData {
  if (!data || typeof data !== "object") return false;
  const d = data as Partial<BackupData>;
  return d.app === "weekwise" && Array.isArray(d.tasks) && Array.isArray(d.lists);
}

// Write a backup back into storage. Fields that are missing in the file
// are left as they are, so an old backup never wipes a newer setting.
export async function restoreBackupData(data: BackupData): Promise<void> {
  const pairs: [string, string][] = [];
  const put = (key: string, value: unknown) => {
    if (value !== undefined && value !== null) pairs.push([key, JSON.stringify(value)]);
  };
  put(TASKS_KEY, data.tasks);
  put(RULES_KEY, data.rules);
  put(LISTS_KEY, data.lists);
  put(PROFILE_KEY, data.profile);
  put(HISTORY_KEY, data.history);
  put(CURRENT_WEEK_KEY, data.currentWeek);
  put(ARCHIVE_KEY, data.archive);
  put(THEME_KEY, data.theme);
  if (pairs.length > 0) await AsyncStorage.multiSet(pairs);
}

export async function getLastBackupAt(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_BACKUP_KEY);
}

export async function setLastBackupAt(iso: string): Promise<void> {
  await AsyncStorage.setItem(LAST_BACKUP_KEY, iso);
}

// Let the user pick a backup file — from iCloud Drive, Google Drive, or
// anywhere else the Files app can reach — and read it as a Weekwise backup.
export async function pickBackupFile(): Promise<
  { status: "ok"; data: BackupData } | { status: "cancelled" } | { status: "invalid" }
> {
  try {
    const res = await DocumentPicker.getDocumentAsync({
      type: "application/json",
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return { status: "cancelled" };
    const text = await FileSystem.readAsStringAsync(res.assets[0].uri);
    const data: unknown = JSON.parse(text);
    return isBackupData(data) ? { status: "ok", data } : { status: "invalid" };
  } catch {
    return { status: "invalid" };
  }
}
