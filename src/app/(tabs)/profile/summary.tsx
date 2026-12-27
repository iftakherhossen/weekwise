import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dayShort, t, useLanguage } from "../../../i18n/strings";
import { DEFAULT_PROFILE, loadProfile } from "../../../storage/settings";
import { loadRules } from "../../../storage/rules";
import { loadTasks } from "../../../storage/tasks";
import { closeOutWeekIfNeeded, taskWeek, weekStartISO, type WeekResult } from "../../../storage/weekHistory";
import { buildWeeklySummary } from "../../../utils/summary";
import { useResponsive } from "../../../utils/responsive";
import type { Rule, Task } from "../../../types";

// The Weekly Summary page — two separate cards: "At a glance" for this
// week (done, priorities, busiest/laziest days with the per-week counts,
// perfect week, rewards earned) and "Feedback" (the feedback note).
// The busiest/laziest counts are exactly as they were on the old Profile
// page (all tied days + how many).
export default function SummaryScreen() {
  const lang = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const resp = useResponsive();
  // Revisiting this page always opens it from the top (see the focus
  // effect below).
  const scrollRef = useRef<ScrollView | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [history, setHistory] = useState<WeekResult[]>([]);

  const refresh = useCallback(async () => {
    const [savedProfile, savedTasks, savedRules] = await Promise.all([
      loadProfile(),
      loadTasks(),
      loadRules(),
    ]);
    const prof = { ...DEFAULT_PROFILE, ...(savedProfile ?? {}) };
    const list = savedTasks ?? [];
    setRules(savedRules ?? []);
    setHistory(await closeOutWeekIfNeeded(list, prof.startDay));
    // A rollover may have replaced the stored list, so reload it fresh.
    // The summary only ever uses this week's tasks.
    const fresh = (await loadTasks()) ?? [];
    const thisStart = weekStartISO(new Date(), prof.startDay);
    setTasks(fresh.filter((t) => taskWeek(t, thisStart) === thisStart));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // Revisiting this page always opens it from the top: the page scrolls
  // back to the top instead of staying where it was left.
  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  const summary = buildWeeklySummary(tasks, rules, history);
  const note = t(lang, summary.noteKey)
    .replace("{done}", String(summary.done))
    .replace("{total}", String(summary.total));

  // "At a glance" day leaders: all tied days for this week + how many
  // there are (e.g. "Saturday — 1", "Saturday, Monday — 2"), or "None".
  const dayLeadersValue = (days: string[]) =>
    days.length === 0
      ? t(lang, "none")
      : `${days.map((d) => dayShort(d, lang)).join(", ")} ${t(lang, "dayCount").replace("{n}", String(days.length))}`;

  const summaryRow = (label: string, value: string) => (
    <View className="flex-row justify-between py-1">
      <Text className="text-base text-gray-500 dark:text-[#A8BFA5]">{label}</Text>
      <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{value}</Text>
    </View>
  );

  return (
    <View
      className="flex-1 bg-[#F2E8CF] dark:bg-[#0F1E12]"
      style={{ paddingTop: Math.max(48, insets.top + 12) }}
    >
      <ScrollView
        ref={scrollRef}
        className={`flex-1 ${resp.padClass}`}
        style={resp.contentStyle}
        contentContainerStyle={{ paddingBottom: 24 }}
        removeClippedSubviews
      >
        <Pressable onPress={() => router.back()} className="self-start mb-4">
          <Text className="text-base text-[#386641] dark:text-[#A8BFA5]">← {t(lang, "back")}</Text>
        </Pressable>
        <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-4`}>
          {t(lang, "weeklySummary")}
        </Text>
        <View className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-4">
          <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "atAGlance")}</Text>
          {summaryRow(t(lang, "summaryDone"), `${summary.done} of ${summary.total}`)}
          {summaryRow(t(lang, "summaryPriorities"), `${summary.prioritiesDone} of ${summary.prioritiesTotal}`)}
          {summaryRow(t(lang, "summaryBusiest"), dayLeadersValue(summary.busiestDays))}
          {summaryRow(t(lang, "summaryLaziest"), dayLeadersValue(summary.laziestDays))}
          {summaryRow(t(lang, "summaryPerfect"), summary.perfect ? t(lang, "yes") : t(lang, "no"))}
          {summaryRow(t(lang, "summaryRewards"), String(summary.rewardsEarned))}
        </View>
        <View className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-4">
          <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "feedback")}</Text>
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{note}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
