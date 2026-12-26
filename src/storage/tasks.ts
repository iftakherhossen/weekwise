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

export async function saveTasks(tasks: Task[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
    return true;
  } catch {
    // A failed save is reported to the caller so it can show an error.
    return false;
  }
}
