import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLanguage, t } from "../i18n/strings";
import type { StartDay } from "./settings";
import type { Task } from "../types";
import { archiveWeek } from "./weekArchive";
import { recordCongratulations } from "./congratulations";
import { addNotification } from "./notifications";
import { DEFAULT_RULES, loadRules } from "./rules";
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

// Add one week's result to the history — but only if that week is not
// already recorded. Importing past weeks uses this so a week that is
// already there is never duplicated or overwritten. Returns true when
// the result was added, false when it was already there.
export async function addWeekResult(result: WeekResult): Promise<boolean> {
  const history = await loadWeekHistory();
  if (history.some((r) => r.weekStart === result.weekStart)) return false;
  const updated = [...history, result].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  await saveWeekHistory(updated);
  return true;
}

// ISO date (yyyy-mm-dd) from LOCAL date parts — not toISOString(), which
// is UTC and lands on the wrong day in the small hours in Finland (UTC+2).
function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// An ISO date shifted by a number of days, as an ISO date string.
export function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

// The week start N weeks after (or before, when negative) the given one.
export function shiftWeekISO(weekStart: string, weeks: number): string {
  return addDaysISO(weekStart, weeks * 7);
}

// ISO 8601 week number of the week starting on weekStart (the number of
// the ISO week its first day belongs to).
export function isoWeekNumber(weekStart: string): number {
  const d = new Date(weekStart + "T00:00:00");
  // Work in UTC so the date never shifts under us.
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (utc.getUTCDay() + 6) % 7; // Monday = 0
  utc.setUTCDate(utc.getUTCDate() - dayNum + 3); // Thursday of this week
  const firstThursday = new Date(Date.UTC(utc.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  return 1 + Math.round((utc.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000));
}

// First day of the week containing the given date, as an ISO date string
// (yyyy-mm-dd). The week starts Monday by default, Sunday or Saturday if chosen.
export function weekStartISO(date: Date, startDay: StartDay = "mon"): string {
  const d = new Date(date);
  const offset =
    startDay === "sun" ? d.getDay() : startDay === "sat" ? (d.getDay() + 1) % 7 : (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return toISODate(d);
}

// Which week a task belongs to. Tasks saved before the week field existed
// have no week and are treated as belonging to the week they were saved
// in — the caller passes that week's start as the fallback.
export function taskWeek(task: Task, fallbackWeek: string): string {
  return task.week ?? fallbackWeek;
}

// Close out the old week when a new week has started: record its result,
// archive its full task list (past weeks are never erased), and copy its
// incomplete tasks into the new week — they appear there to be done, and
// they stay in the archived past week too (a copy, not a move). Tasks
// saved for future weeks are kept as they are. Returns the updated
// history and the task list the week page should now show.
// Safe to call on every screen focus — it only acts when the week changed.
async function doRollover(
  tasks: Task[],
  startDay: StartDay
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
    // Only the old week's tasks are closed out — tasks already saved for
    // future weeks stay untouched.
    const oldWeekTasks = tasks.filter((t) => taskWeek(t, stored) === stored);
    const kept = tasks.filter((t) => taskWeek(t, stored) !== stored);
    const total = oldWeekTasks.length;
    const done = oldWeekTasks.filter((t) => t.done).length;
    const perfect = total > 0 && done === total;
    const updated = [...history, { weekStart: stored, total, done, perfect }];
    await saveWeekHistory(updated);
    await archiveWeek(stored, oldWeekTasks, weekDayLeaders(oldWeekTasks));
    // The first Rule Book rule ("complete the week with 0 tasks left")
    // was met — the week ended with nothing left. Save a congratulations
    // summary so the app can show it once when the new week opens, and
    // keep it for the inbox later. If the rule was deleted or paused,
    // there is nothing to congratulate.
    if (perfect) {
      try {
        const rules = (await loadRules()) ?? DEFAULT_RULES;
        const firstRule = rules.find((r) => r.id === "default-zero-left");
        if (firstRule && !firstRule.paused) {
          await recordCongratulations({
            weekStart: stored,
            done,
            total,
            perfect,
            rewardText: firstRule.reward,
          });
          // The same congratulations goes into the notification inbox,
          // with the week's numbers and the first rule's reward text.
          const lang = getLanguage();
          await addNotification({
            title: t(lang, "congratsTitle"),
            message: t(lang, "congratsNotifMessage")
              .replace("{done}", String(done))
              .replace("{total}", String(total))
              .replace("{reward}", firstRule.reward),
            type: "congratulations",
          });
        }
      } catch {
        // Ignore — the summary just won't be saved.
      }
    }
    // Incomplete tasks are copied (fresh ids, not done) into the new week
    // so the user can finish them; the archived week keeps its own copy.
    const carried = oldWeekTasks
      .filter((t) => !t.done)
      .map((t, i) => ({
        ...t,
        id: `carried-${Date.now()}-${i}`,
        done: false,
        completedDay: null,
        week: thisStart,
        // A fresh copy for the new week, so it counts as updated now.
        updatedAt: new Date().toISOString(),
      }));
    const nextTasks = [...kept, ...carried];
    await AsyncStorage.setItem(CURRENT_WEEK_KEY, thisStart);
    await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(nextTasks));
    return { history: updated, tasks: nextTasks, rolledOver: true };
  } catch {
    return { history, tasks, rolledOver: false };
  }
}

// Close out the old week when a new week has started and return the
// updated history. The Week tab calls rolloverTasksIfNeeded instead, which
// also hands back the tasks to show.
export async function closeOutWeekIfNeeded(
  tasks: Task[],
  startDay: StartDay = "mon"
): Promise<WeekResult[]> {
  const { history } = await doRollover(tasks, startDay);
  return history;
}

// Same rollover as closeOutWeekIfNeeded, but also hands back the tasks the
// week page should now show: the new week's tasks (kept future tasks plus
// the incomplete ones copied over), the same tasks otherwise. The Week tab
// calls this on refresh so a new week starts with its carried-over tasks
// even if Profile was never opened.
export async function rolloverTasksIfNeeded(
  tasks: Task[],
  startDay: StartDay = "mon"
): Promise<{ history: WeekResult[]; tasks: Task[]; rolledOver: boolean }> {
  return doRollover(tasks, startDay);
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

// All days tied for the most / fewest done tasks in a week (Mon–Sun order).
// Used for the per-week busiest/laziest counts in the weekly summary.
// If nothing was done that week, both are empty.
export function weekDayLeaders(tasks: Task[]): { busiest: string[]; laziest: string[] } {
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const perDay = DAYS.map((day) => ({
    day,
    count: tasks.filter((t) => t.done && t.completedDay === day).length,
  }));
  const max = Math.max(...perDay.map((d) => d.count));
  if (max === 0) return { busiest: [], laziest: [] };
  const min = Math.min(...perDay.map((d) => d.count));
  return {
    busiest: perDay.filter((d) => d.count === max).map((d) => d.day),
    laziest: perDay.filter((d) => d.count === min).map((d) => d.day),
  };
}
