import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Rule } from "../types";

export const RULES_KEY = "weekwise.rules.v1";

export const DEFAULT_RULES: Rule[] = [
  {
    id: "default-zero-left",
    text: "Complete the week with 0 tasks left",
    cycle: "weekly",
    reward: "You deserve a gift",
    paused: false,
  },
];

export async function loadRules(): Promise<Rule[] | null> {
  try {
    const raw = await AsyncStorage.getItem(RULES_KEY);
    return raw ? (JSON.parse(raw) as Rule[]) : null;
  } catch {
    return null;
  }
}

export async function saveRules(rules: Rule[]): Promise<void> {
  try {
    await AsyncStorage.setItem(RULES_KEY, JSON.stringify(rules));
  } catch {
    // Ignore — the rules just won't persist.
  }
}
