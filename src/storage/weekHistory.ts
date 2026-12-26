import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Task } from "../types";
import { archiveWeek } from "./weekArchive";
import { TASKS_KEY } from "./tasks";

export interface WeekResult {
  weekStart: string; // ISO date of the Monday (or Sunday) the week starts
  total: number;
  done: number;
  perfect: boolean;
}

export const HISTORY_KEY = "weekwise.weekHistory.v1";
export const CURRENT_WEEK_KEY = "weekwise.currentWeek.v1";

export async function loadWeekHistory(): Promise<WeekResult[]> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as WeekResult[]) : [];
  } catch {
    return [];
  }
}

export async function saveWeekHistory(history: WeekResult[]): Promise<void> {
  try {
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Ignore — the history just won't persist.
  }
}

// ISO date (yyyy-mm-dd) from LOCAL date parts — not toISOString(), which
// is UTC and lands on the wrong day in the small hours in Finland (UTC+2).
function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// First day of the week containing the given date, as an ISO date string
// (yyyy-mm-dd). The week starts Monday by default, Sunday if chosen.
export function weekStartISO(date: Date, startDay: "mon" | "sun" = "mon"): string {
  const d = new Date(date);
  const offset = startDay === "sun" ? d.getDay() : (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return toISODate(d);
}

// Close out the old week when a new week has started: record its result,
// archive its full task list (past weeks are never erased), and clear the
// current tasks so the new week starts fresh. Returns the updated history.
// Safe to call on every screen focus — it only acts when the week changed.
export async function closeOutWeekIfNeeded(
  tasks: Task[],
  startDay: "mon" | "sun" = "mon"
): Promise<WeekResult[]> {
  const history = await loadWeekHistory();
  const thisStart = weekStartISO(new Date(), startDay);
  try {
    const stored = await AsyncStorage.getItem(CURRENT_WEEK_KEY);
    if (!stored) {
      await AsyncStorage.setItem(CURRENT_WEEK_KEY, thisStart);
      return history;
    }
    if (stored === thisStart) return history;
    const total = tasks.length;
    const done = tasks.filter((t) => t.done).length;
    const perfect = total > 0 && done === total;
    const updated = [...history, { weekStart: stored, total, done, perfect }];
    await saveWeekHistory(updated);
    await archiveWeek(stored, tasks);
    await AsyncStorage.setItem(CURRENT_WEEK_KEY, thisStart);
    await AsyncStorage.setItem(TASKS_KEY, "[]");
    return updated;
  } catch {
    return history;
  }
}

// Same rollover as closeOutWeekIfNeeded, but also hands back the tasks the
// week page should now show: [] when a new week started, the same tasks
// otherwise. The Week tab calls this on refresh so a new week starts fresh
// even if Profile was never opened.
export async function rolloverTasksIfNeeded(
  tasks: Task[],
  startDay: "mon" | "sun" = "mon"
): Promise<{ history: WeekResult[]; tasks: Task[]; rolledOver: boolean }> {
  const history = await loadWeekHistory();
  const thisStart = weekStartISO(new Date(), startDay);
  try {
    const stored = await AsyncStorage.getItem(CURRENT_WEEK_KEY);
    if (!stored) {
      await AsyncStorage.setItem(CURRENT_WEEK_KEY, thisStart);
      return { history, tasks, rolledOver: false };
    }
    if (stored === thisStart) return { history, tasks, rolledOver: false };
    const updated = await closeOutWeekIfNeeded(tasks, startDay);
    return { history: updated, tasks: [], rolledOver: true };
  } catch {
    return { history, tasks, rolledOver: false };
  }
}

// Consecutive perfect weeks, counting back from the most recent recorded week.
export function perfectStreak(history: WeekResult[]): number {
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].perfect) streak++;
    else break;
  }
  return streak;
}
