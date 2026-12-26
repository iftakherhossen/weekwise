import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Task } from "../types";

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

// First day of the week containing the given date, as an ISO date string
// (yyyy-mm-dd). The week starts Monday by default, Sunday if chosen.
export function weekStartISO(date: Date, startDay: "mon" | "sun" = "mon"): string {
  const d = new Date(date);
  const offset = startDay === "sun" ? d.getDay() : (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d.toISOString().split("T")[0];
}

// If a new week has started since the tasks were last recorded, close out
// the old week from the tasks as they stand and start tracking the new one.
// Until the week page resets tasks at week rollover, the old week's result
// is the tasks as they stand when the new week is first opened.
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
    await AsyncStorage.setItem(CURRENT_WEEK_KEY, thisStart);
    return updated;
  } catch {
    return history;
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
