// Congratulations summaries — one per week that ended with the first
// Rule Book rule met ("complete the week with 0 tasks left"). A summary
// is saved when the week rolls over, shown once the first time the app
// opens in the new week, and kept here so it can also appear in the
// notifications/inbox page when that is introduced later.
import AsyncStorage from "@react-native-async-storage/async-storage";

export interface Congratulations {
  weekStart: string; // ISO date of the first day of the week that just ended
  done: number;
  total: number;
  perfect: boolean;
  rewardText: string; // the first rule's reward text
  shown: boolean; // true once the summary has been shown on app open
  createdAt: string; // ISO timestamp, when the week rolled over
}

export const CONGRATULATIONS_KEY = "weekwise.congratulations.v1";

export async function loadCongratulations(): Promise<Congratulations[]> {
  try {
    const raw = await AsyncStorage.getItem(CONGRATULATIONS_KEY);
    return raw ? (JSON.parse(raw) as Congratulations[]) : [];
  } catch {
    return [];
  }
}

export async function saveCongratulations(list: Congratulations[]): Promise<void> {
  try {
    await AsyncStorage.setItem(CONGRATULATIONS_KEY, JSON.stringify(list));
  } catch {
    // Ignore — the summary just won't persist.
  }
}

// Save a congratulations summary for a week that just ended with the
// first rule met. If that week already has one, replace it instead of
// duplicating it.
export async function recordCongratulations(
  entry: Omit<Congratulations, "shown" | "createdAt">
): Promise<Congratulations[]> {
  const list = await loadCongratulations();
  const record: Congratulations = { ...entry, shown: false, createdAt: new Date().toISOString() };
  const updated = [
    ...list.filter((c) => c.weekStart !== entry.weekStart),
    record,
  ].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  await saveCongratulations(updated);
  return updated;
}

// Mark a week's summary as shown, so it is only shown once on app open.
export async function markCongratulationsShown(weekStart: string): Promise<void> {
  const list = await loadCongratulations();
  const updated = list.map((c) => (c.weekStart === weekStart ? { ...c, shown: true } : c));
  await saveCongratulations(updated);
}
