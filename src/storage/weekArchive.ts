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
  busiestDays?: string[]; // per-week busiest days (all tied, English abbrevs) — for rules later
  laziestDays?: string[]; // per-week laziest days (all tied) — for rules later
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
export async function archiveWeek(
  weekStart: string,
  tasks: Task[],
  leaders?: { busiest: string[]; laziest: string[] }
): Promise<ArchivedWeek[]> {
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
    ...(leaders ? { busiestDays: leaders.busiest, laziestDays: leaders.laziest } : {}),
  };
  const updated = [...archive.filter((w) => w.weekStart !== weekStart), entry].sort((a, b) =>
    a.weekStart.localeCompare(b.weekStart)
  );
  await saveWeekArchive(updated);
  return updated;
}

// Add one finished week to the archive — but only if that week is not
// already there. Unlike archiveWeek (which replaces), this never
// overwrites an existing week, so importing past weeks can never
// duplicate or clobber what is already archived. Returns true when the
// week was added, false when it was already there.
export async function addArchivedWeek(week: ArchivedWeek): Promise<boolean> {
  const archive = await loadWeekArchive();
  if (archive.some((w) => w.weekStart === week.weekStart)) return false;
  const updated = [...archive, week].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  await saveWeekArchive(updated);
  return true;
}

// Merge to-dos into an archived week: add the tasks that are not already
// there (by id) and recompute the totals from the merged list. If the week
// is not archived yet, add it whole. Leaders from the file are kept only
// for a newly added week; an existing week's leaders are left as they
// are. Returns how many tasks were added, whether the week is new, and
// the merged totals (for the history summary of a newly added week).
export async function mergeTasksIntoArchivedWeek(
  weekStart: string,
  tasks: Task[],
  leaders?: { busiestDays?: string[]; laziestDays?: string[] }
): Promise<{ added: number; isNew: boolean; total: number; done: number }> {
  const archive = await loadWeekArchive();
  const existing = archive.find((w) => w.weekStart === weekStart);
  if (!existing) {
    const total = tasks.length;
    const done = tasks.filter((t) => t.done).length;
    const entry: ArchivedWeek = {
      weekStart,
      weekEnd: weekEndISO(weekStart),
      tasks,
      total,
      done,
      perfect: total > 0 && done === total,
      ...(leaders?.busiestDays ? { busiestDays: leaders.busiestDays } : {}),
      ...(leaders?.laziestDays ? { laziestDays: leaders.laziestDays } : {}),
    };
    await saveWeekArchive([...archive, entry].sort((a, b) => a.weekStart.localeCompare(b.weekStart)));
    return { added: tasks.length, isNew: true, total, done };
  }
  const existingIds = new Set(existing.tasks.map((t) => t.id));
  const newTasks = tasks.filter((t) => !existingIds.has(t.id));
  if (newTasks.length === 0) return { added: 0, isNew: false, total: existing.total, done: existing.done };
  const merged = [...existing.tasks, ...newTasks];
  const total = merged.length;
  const done = merged.filter((t) => t.done).length;
  const updated: ArchivedWeek = {
    ...existing,
    tasks: merged,
    total,
    done,
    perfect: total > 0 && done === total,
  };
  await saveWeekArchive(archive.map((w) => (w.weekStart === weekStart ? updated : w)));
  return { added: newTasks.length, isNew: false, total, done };
}
