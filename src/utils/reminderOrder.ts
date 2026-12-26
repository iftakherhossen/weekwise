// Reminder order — which undone task a reminder names.
// His rule: even in random mode, dated tasks jump the queue.
// 1. Today's meetings first (day is today, earliest time first).
// 2. Then any task with a day/time or a deadline (earliest date first).
// 3. Then everything else (oldest first).
// Use this in notifications.ts wherever reminder tasks are picked, so
// task deadlines feed the same order meetings already use.
import { dayShort, localeFor, t } from "../i18n/strings";
import type { Language } from "../storage/settings";
import type { Task } from "../types";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// ISO date of the next occurrence of a weekday, counting today as 0.
function nextDateForDay(day: string, today: string): string {
  const idx = DAYS.indexOf(day);
  const todayIdx = DAYS.indexOf(today);
  const diff = idx < 0 || todayIdx < 0 ? 0 : (idx - todayIdx + 7) % 7;
  const d = new Date();
  d.setDate(d.getDate() + diff);
  return d.toISOString().split("T")[0];
}

function dateKey(task: Task, today: string): string {
  if (task.deadline) return task.deadline;
  if (task.day) return nextDateForDay(task.day, today);
  return "9999-12-31";
}

function rank(task: Task, today: string): number {
  if (task.list === "meeting" && task.day === today) return 0;
  if (task.day || task.time || task.deadline) return 1;
  return 2;
}

export function orderTasksForReminders(tasks: Task[], today: string): Task[] {
  const undone = tasks.filter((t) => !t.done);
  return [...undone].sort((a, b) => {
    const byRank = rank(a, today) - rank(b, today);
    if (byRank !== 0) return byRank;
    const byDate = dateKey(a, today).localeCompare(dateKey(b, today));
    if (byDate !== 0) return byDate;
    const byTime = (a.time ?? "23:59").localeCompare(b.time ?? "23:59");
    if (byTime !== 0) return byTime;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

// Short label for a dated task, e.g. "Mon 10:00" or "Deadline: Fri 26 Dec".
// Returns null when the task has no day, time or deadline.
export function datedLabel(task: Task, lang: Language): string | null {
  if (task.day || task.time) {
    return [task.day ? dayShort(task.day, lang) : null, task.time].filter(Boolean).join(" ");
  }
  if (task.deadline) {
    const d = new Date(task.deadline + "T00:00:00");
    const when = d.toLocaleDateString(localeFor(lang), { weekday: "short", day: "numeric", month: "short" });
    return `${t(lang, "deadline")}: ${when}`;
  }
  return null;
}
