import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ListDef } from "../types";

export const LISTS_KEY = "weekwise.lists.v1";

export const DEFAULT_LISTS: ListDef[] = [
  { id: "priority", name: "Priorities", kind: "week", builtin: true, visible: true },
  { id: "todo", name: "To-do", kind: "week", builtin: true, visible: true },
  { id: "meeting", name: "Meetings", kind: "dated", builtin: true, visible: true },
  { id: "reminder", name: "Reminders", kind: "week", builtin: true, visible: true },
];

export async function loadLists(): Promise<ListDef[] | null> {
  try {
    const raw = await AsyncStorage.getItem(LISTS_KEY);
    return raw ? (JSON.parse(raw) as ListDef[]) : null;
  } catch {
    return null;
  }
}

export async function saveLists(lists: ListDef[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(LISTS_KEY, JSON.stringify(lists));
    return true;
  } catch {
    // A failed save is reported to the caller so it can show an error.
    return false;
  }
}
