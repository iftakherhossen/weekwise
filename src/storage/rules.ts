import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Rule } from "../types";

export const RULES_KEY = "weekwise.rules.v1";

export const DEFAULT_RULES: Rule[] = [
  {
    id: "default-zero-left",
    title: "Weekly goal",
    text: "Complete the week with 0 tasks left",
    items: ["Complete the week with 0 tasks left"],
    cycle: "weekly",
    reward: "You deserve a gift",
    paused: false,
  },
];

export async function loadRules(titleFor?: (n: number) => string): Promise<Rule[] | null> {
  try {
    const raw = await AsyncStorage.getItem(RULES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Rule[];
    // The next "Rule N" number: one past the highest N already used, so the
    // count keeps increasing even if a rule was deleted. Titles may be in
    // any of the app's languages, so match all three words for "Rule".
    let next = 1;
    for (const r of parsed) {
      const m = /^(?:Rule|নিয়ম|Sääntö) ([0-9]+)$/.exec(r.title ?? "");
      if (m) next = Math.max(next, parseInt(m[1], 10) + 1);
    }
    // Migrate old rules: turn a `text`-only rule into a one-item list, and
    // give every untitled rule the next "Rule N" number, sequentially.
    return parsed.map((r) => {
      const items =
        !r.items || r.items.length === 0 ? (r.text ? [r.text] : []) : r.items;
      let title = r.title;
      if (!title) {
        title = titleFor ? titleFor(next) : `Rule ${next}`;
        next += 1;
      }
      return { ...r, items, title };
    });
  } catch {
    return null;
  }
}

export async function saveRules(rules: Rule[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(RULES_KEY, JSON.stringify(rules));
    return true;
  } catch {
    // A failed save is reported to the caller so it can show an error.
    return false;
  }
}
