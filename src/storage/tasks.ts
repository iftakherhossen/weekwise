import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Task } from "../types";

export const TASKS_KEY = "weekwise.tasks.v1";

export async function loadTasks(): Promise<Task[] | null> {
  try {
    const raw = await AsyncStorage.getItem(TASKS_KEY);
    return raw ? (JSON.parse(raw) as Task[]) : null;
  } catch {
    return null;
  }
}

export async function saveTasks(tasks: Task[]): Promise<void> {
  try {
    await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore save errors for now — tasks just won't persist.
  }
}
