// Week archive — past weeks are kept forever, never erased.
// A week is archived when the next week starts (see weekHistory.ts).
// The Week tab then starts fresh, and Profile shows these past weeks.
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Task } from "../types";

export interface ArchivedWeek {
  weekStart: string; // ISO date of the first day of that week
  weekEnd: string; // ISO date of the last day of that week
  tasks: Task[]; // the week's tasks exactly as they stood at close-out
  total: number;
  done: number;
  perfect: boolean;
}

export const ARCHIVE_KEY = "weekwise.weekArchive.v1";

export async function loadWeekArchive(): Promise<ArchivedWeek[]> {
  try {
    const raw = await AsyncStorage.getItem(ARCHIVE_KEY);
    return raw ? (JSON.parse(raw) as ArchivedWeek[]) : [];
  } catch {
    return [];
  }
}

export async function saveWeekArchive(archive: ArchivedWeek[]): Promise<void> {
  try {
    await AsyncStorage.setItem(ARCHIVE_KEY, JSON.stringify(archive));
  } catch {
    // Ignore — the archive just won't persist.
  }
}

// Last day of the week that starts on weekStart (6 days later).
// Local date parts, not toISOString() (UTC) — see weekHistory.ts.
export function weekEndISO(weekStart: string): string {
  const d = new Date(weekStart + "T00:00:00");
  d.setDate(d.getDate() + 6);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Add one finished week to the archive. If that week is already archived
// (e.g. rollover ran twice), replace it instead of duplicating it.
export async function archiveWeek(weekStart: string, tasks: Task[]): Promise<ArchivedWeek[]> {
  const archive = await loadWeekArchive();
  const total = tasks.length;
  const done = tasks.filter((t) => t.done).length;
  const entry: ArchivedWeek = {
    weekStart,
    weekEnd: weekEndISO(weekStart),
    tasks,
    total,
    done,
    perfect: total > 0 && done === total,
  };
  const updated = [...archive.filter((w) => w.weekStart !== weekStart), entry].sort((a, b) =>
    a.weekStart.localeCompare(b.weekStart)
  );
  await saveWeekArchive(updated);
  return updated;
}
