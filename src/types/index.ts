export type TaskList = string;

export interface ListDef {
  id: string;
  name: string;
  kind: "week" | "dated";
  builtin: boolean;
  visible: boolean;
}

export interface Rule {
  id: string;
  title?: string;
  text: string;
  items?: string[];
  cycle: "weekly" | "2" | "4" | "5" | "custom-weeks" | "custom-dates";
  cycleWeeks?: number;
  startDate?: string;
  endDate?: string;
  reward: string;
  paused: boolean;
}

export interface Task {
  id: string;
  title: string;
  list: TaskList;
  done: boolean;
  completedDay: string | null;
  // ISO date (yyyy-mm-dd) of the first day of the week this task belongs
  // to. Tasks saved before this field existed have no week and are treated
  // as belonging to the current week.
  week?: string;
  deadline?: string;
  note?: string;
  day?: string;
  time?: string;
  priority?: number;
  remindTime?: string;
  createdAt: string;
  // ISO timestamp of the last change to this task. Optional: tasks saved
  // before this field existed have none until they are next updated
  // (loadTasks backfills it from createdAt, so the modal always has a
  // sensible value).
  updatedAt?: string;
}
