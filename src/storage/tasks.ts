import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Task } from "../types";

export const TASKS_KEY = "weekwise.tasks.v1";

export async function loadTasks(): Promise<Task[] | null> {
  try {
    const raw = await AsyncStorage.getItem(TASKS_KEY);
    if (!raw) return null;
    const tasks = JSON.parse(raw) as Task[];
    // Tasks saved before updatedAt existed get it from createdAt, so the
    // detail modal always has a sensible "Updated" value instead of
    // "Not set" for old tasks.
    return tasks.map((t) => (t.updatedAt ? t : { ...t, updatedAt: t.createdAt }));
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
