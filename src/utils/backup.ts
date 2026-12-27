import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
// The legacy file-system API: the main "expo-file-system" entry in SDK 58
// only exports the new File/Directory classes, and its legacy function names
// throw at runtime — so the real legacy API is imported from "/legacy".
import * as FileSystem from "expo-file-system/legacy";
import { LISTS_KEY } from "../storage/lists";
import { RULES_KEY } from "../storage/rules";
import { PROFILE_KEY } from "../storage/settings";
import { loadTasks, saveTasks, TASKS_KEY } from "../storage/tasks";
import { addWeekResult, CURRENT_WEEK_KEY, HISTORY_KEY, type WeekResult } from "../storage/weekHistory";
import { ARCHIVE_KEY, mergeTasksIntoArchivedWeek, weekEndISO, type ArchivedWeek } from "../storage/weekArchive";
import type { Task } from "../types";

// One file holds the whole app: tasks, lists, rules, profile, and the
// history of past weeks — so a restore brings back everything, including
// weeks that are already over. Past weeks are never left out of a backup.
export const BACKUP_FILE_NAME = "weekwise-backup.json";
export const LAST_BACKUP_KEY = "weekwise.lastBackupAt.v1";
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

// One to-do from a backup file: it must have an id and a title, or it
// is not a task. Missing fields are filled in with safe defaults, so a
// half-formed task can never crash the app (e.g. the reminder scheduler
// sorts by createdAt, which must be a string).
function asTask(value: unknown): Task | null {
  if (!value || typeof value !== "object") return null;
  const task = value as Partial<Task>;
  if (typeof task.id !== "string" || task.id.length === 0) return null;
  if (typeof task.title !== "string") return null;
  return {
    ...task,
    id: task.id,
    title: task.title,
    list: typeof task.list === "string" ? task.list : "todo",
    done: task.done === true,
    completedDay: typeof task.completedDay === "string" ? task.completedDay : null,
    createdAt: typeof task.createdAt === "string" ? task.createdAt : new Date().toISOString(),
  };
}

// An archived week from a backup file: a weekStart and its task list.
// Anything else (totals, perfect, busiest/laziest days) is recomputed or
// kept only when it is the right shape, so a bad file can never store
// nonsense in the archive.
function asArchivedWeek(value: unknown): ArchivedWeek | null {
  if (!value || typeof value !== "object") return null;
  const w = value as Partial<ArchivedWeek>;
  if (typeof w.weekStart !== "string" || w.weekStart.length === 0) return null;
  if (!Array.isArray(w.tasks)) return null;
  // Tasks that are not real to-dos are dropped, so a bad file can never
  // store nonsense in the archive.
  const tasks = w.tasks.map(asTask).filter((t): t is Task => t !== null);
  const total = tasks.length;
  const done = tasks.filter((t) => t.done).length;
  const stringList = (v: unknown): string[] | undefined =>
    Array.isArray(v) ? v.filter((d): d is string => typeof d === "string") : undefined;
  const busiestDays = stringList(w.busiestDays);
  const laziestDays = stringList(w.laziestDays);
  return {
    weekStart: w.weekStart,
    weekEnd:
      typeof w.weekEnd === "string" && w.weekEnd.length > 0 ? w.weekEnd : weekEndISO(w.weekStart),
    tasks,
    total,
    done,
    perfect: total > 0 && done === total,
    ...(busiestDays ? { busiestDays } : {}),
    ...(laziestDays ? { laziestDays } : {}),
  };
}

// A per-week summary from a backup file.
function asWeekResult(value: unknown): WeekResult | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Partial<WeekResult>;
  if (typeof r.weekStart !== "string" || r.weekStart.length === 0) return null;
  if (typeof r.total !== "number" || typeof r.done !== "number" || typeof r.perfect !== "boolean")
    return null;
  return { weekStart: r.weekStart, total: r.total, done: r.done, perfect: r.perfect };
}

// Import ONLY the to-dos from a backup file — no rules, lists, profile,
// theme, settings, or current-week marker — from ANY week in the file
// (past, present, or future). The file's current-week tasks (grouped by
// their week field, falling back to the app's current week) and every
// archived week are merged in: tasks already there (by id) are skipped,
// and nothing already in the app is removed or replaced. History
// summaries are merged for weeks newly added to the archive. Returns how
// many weeks contributed at least one new to-do, how many contributed
// nothing, and how many to-dos were added.
export async function importPastWeeks(
  data: BackupData,
  currentWeekStart: string
): Promise<{ imported: number; skipped: number; tasksAdded: number }> {
  // Group every to-do in the file by its week.
  const byWeek = new Map<string, Task[]>();
  const addTasks = (weekStart: string, tasks: Task[]) => {
    if (tasks.length === 0) return;
    const list = byWeek.get(weekStart) ?? [];
    list.push(...tasks);
    byWeek.set(weekStart, list);
  };
  if (Array.isArray(data.tasks)) {
    for (const value of data.tasks) {
      const task = asTask(value);
      if (!task) continue;
      // A task with no week belongs to the current week (see types).
      addTasks(
        typeof task.week === "string" && task.week.length > 0 ? task.week : currentWeekStart,
        [task]
      );
    }
  }
  const archivedWeeks: ArchivedWeek[] = [];
  let skipped = 0;
  if (Array.isArray(data.archive)) {
    for (const value of data.archive) {
      const week = asArchivedWeek(value);
      if (!week) {
        skipped++;
        continue;
      }
      archivedWeeks.push(week);
      addTasks(week.weekStart, week.tasks);
    }
  }
  const summaries = new Map<string, WeekResult>();
  if (Array.isArray(data.history)) {
    for (const value of data.history) {
      const result = asWeekResult(value);
      if (result) summaries.set(result.weekStart, result);
    }
  }
  let imported = 0;
  let tasksAdded = 0;
  const storedTasks = (await loadTasks()) ?? [];
  const storedIds = new Set(storedTasks.map((t) => t.id));
  for (const [weekStart, tasks] of byWeek) {
    // De-duplicate within the file itself (the same to-do can appear in
    // both the file's current week and its archive).
    const seen = new Set<string>();
    const fresh = tasks.filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
    if (weekStart === currentWeekStart) {
      const newOnes = fresh.filter((t) => !storedIds.has(t.id));
      if (newOnes.length === 0) {
        skipped++;
        continue;
      }
      storedTasks.push(...newOnes);
      await saveTasks(storedTasks);
      for (const t of newOnes) storedIds.add(t.id);
      imported++;
      tasksAdded += newOnes.length;
    } else {
      const week = archivedWeeks.find((w) => w.weekStart === weekStart);
      const result = await mergeTasksIntoArchivedWeek(weekStart, fresh, {
        busiestDays: week?.busiestDays,
        laziestDays: week?.laziestDays,
      });
      if (result.added === 0) {
        skipped++;
        continue;
      }
      imported++;
      tasksAdded += result.added;
      if (result.isNew) {
        // Merge the file's history summary for a newly added week; if
        // the file has none, record one from the merged week.
        const summary = summaries.get(weekStart) ?? {
          weekStart,
          total: result.total,
          done: result.done,
          perfect: result.total > 0 && result.done === result.total,
        };
        await addWeekResult(summary);
      }
    }
  }
  return { imported, skipped, tasksAdded };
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
