export type TaskList = "todo" | "priority" | "meeting" | "reminder";

export interface Task {
  id: string;
  title: string;
  list: TaskList;
  done: boolean;
  completedDay: string | null; // set when ticked off, e.g. "Mon"
  deadline?: string;
  note?: string;
  day?: string;  // meetings only
  time?: string; // meetings only
  createdAt: string;
}