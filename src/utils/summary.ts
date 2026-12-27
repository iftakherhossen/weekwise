import { perfectStreak, weekDayLeaders, type WeekResult } from "../storage/weekHistory";
import type { Rule, Task } from "../types";

export interface WeeklySummary {
  done: number;
  total: number;
  prioritiesDone: number;
  prioritiesTotal: number;
  busiestDay: string | null; // English day abbrev, e.g. "Sat"
  laziestDay: string | null;
  busiestDays: string[]; // all days tied for busiest this week (English abbrevs)
  laziestDays: string[]; // all days tied for laziest this week
  perfect: boolean;
  rewardsEarned: number;
  noteKey: "notePerfect" | "noteGood" | "noteSome" | "noteStart";
}

export function buildWeeklySummary(tasks: Task[], rules: Rule[], history: WeekResult[]): WeeklySummary {
  const done = tasks.filter((t) => t.done).length;
  const total = tasks.length;
  const priorities = tasks.filter((t) => t.list === "priority");
  const prioritiesDone = priorities.filter((t) => t.done).length;

  // All days tied for busiest / laziest this week (Mon–Sun order).
  // The counts are the array lengths; the single day is the first tied day.
  const leaders = weekDayLeaders(tasks);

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
    busiestDay: leaders.busiest[0] ?? null,
    laziestDay: leaders.laziest[0] ?? null,
    busiestDays: leaders.busiest,
    laziestDays: leaders.laziest,
    perfect,
    rewardsEarned,
    noteKey,
  };
}
