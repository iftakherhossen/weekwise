import { perfectStreak, type WeekResult } from "../storage/weekHistory";
import type { Rule, Task } from "../types";

export interface WeeklySummary {
  done: number;
  total: number;
  prioritiesDone: number;
  prioritiesTotal: number;
  busiestDay: string | null; // English day abbrev, e.g. "Sat"
  laziestDay: string | null;
  perfect: boolean;
  rewardsEarned: number;
  noteKey: "notePerfect" | "noteGood" | "noteSome" | "noteStart";
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function buildWeeklySummary(tasks: Task[], rules: Rule[], history: WeekResult[]): WeeklySummary {
  const done = tasks.filter((t) => t.done).length;
  const total = tasks.length;
  const priorities = tasks.filter((t) => t.list === "priority");
  const prioritiesDone = priorities.filter((t) => t.done).length;

  const perDay = DAYS.map((day) => ({
    day,
    count: tasks.filter((t) => t.done && t.completedDay === day).length,
  }));
  const busiest = perDay.reduce((a, b) => (b.count > a.count ? b : a), perDay[0]);
  const laziest = perDay.reduce((a, b) => (b.count < a.count ? b : a), perDay[0]);

  const perfect = total > 0 && done === total;
  const streak = perfectStreak(history);
  let rewardsEarned = 0;
  for (const rule of rules) {
    if (rule.paused) continue;
    if (rule.cycle === "weekly") {
      if (perfect) rewardsEarned++;
    } else if (streak >= parseInt(rule.cycle, 10)) {
      rewardsEarned++;
    }
  }

  const noteKey =
    perfect ? "notePerfect" : total === 0 ? "noteStart" : done / total >= 0.5 ? "noteGood" : "noteSome";

  return {
    done,
    total,
    prioritiesDone,
    prioritiesTotal: priorities.length,
    busiestDay: busiest.count > 0 ? busiest.day : null,
    laziestDay: busiest.count === 0 ? null : laziest.day,
    perfect,
    rewardsEarned,
    noteKey,
  };
}
