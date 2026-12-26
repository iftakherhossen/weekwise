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
  text: string;
  cycle: "weekly" | "2" | "4" | "5";
  reward: string;
  paused: boolean;
}

export interface Task {
  id: string;
  title: string;
  list: TaskList;
  done: boolean;
  completedDay: string | null;
  deadline?: string;
  note?: string;
  day?: string;
  time?: string;
  createdAt: string;
}
