import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PressIcon } from "../../../components/AnimatedGlyph";
import { dayShort, t, useLanguage } from "../../../i18n/strings";
import { DEFAULT_PROFILE, loadProfile, type StartDay } from "../../../storage/settings";
import { loadRules } from "../../../storage/rules";
import { loadTasks } from "../../../storage/tasks";
import { loadWeekArchive, type ArchivedWeek } from "../../../storage/weekArchive";
import { isoWeekNumber, rolloverTasksIfNeeded, taskWeek, weekStartISO, type WeekResult } from "../../../storage/weekHistory";
import { buildWeeklySummary } from "../../../utils/summary";
import { useResponsive } from "../../../utils/responsive";
import type { Rule, Task } from "../../../types";

// The Weekly Summary page — two separate cards: "At a glance" for the
// selected week (done, priorities, busiest/laziest days with the
// per-week counts, perfect week, rewards earned) and "Feedback" (the
// feedback note). The busiest/laziest counts are exactly as they were
// on the old Profile page (all tied days + how many).
// A week slider (same pattern as the Week tab) moves between weeks —
// every week's summary stays available, and the page opens on this
// week. Past weeks use their archived task list.
export default function SummaryScreen() {
  const lang = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const resp = useResponsive();
  // Revisiting this page always opens it from the top (see the focus
  // effect below).
  const scrollRef = useRef<ScrollView | null>(null);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [archive, setArchive] = useState<ArchivedWeek[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [history, setHistory] = useState<WeekResult[]>([]);
  const [startDay, setStartDay] = useState<StartDay>("mon");
  // The week being viewed (ISO week start), or null for the current week.
  const [viewWeekStart, setViewWeekStart] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [savedProfile, savedTasks, savedRules, savedArchive] = await Promise.all([
      loadProfile(),
      loadTasks(),
      loadRules(),
      loadWeekArchive(),
    ]);
    const prof = { ...DEFAULT_PROFILE, ...(savedProfile ?? {}) };
    setStartDay(prof.startDay);
    setRules(savedRules ?? []);
    setArchive(savedArchive ?? []);
    // A rollover may have replaced the stored list — use the tasks the
    // rollover hands back, and move the view back to the new current week.
    const rolled = await rolloverTasksIfNeeded(savedTasks ?? [], prof.startDay);
    setHistory(rolled.history);
    if (rolled.rolledOver) setViewWeekStart(null);
    setAllTasks(rolled.tasks);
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

  // Week slider: the weeks we know about — archived past weeks that
  // have tasks, the current week, and any future weeks that have tasks
  // saved under them. A past week with no tasks is left out, so the
  // slider never lands on a week with no data.
  const currentWeekStart = weekStartISO(new Date(), startDay);
  const knownWeeks = Array.from(
    new Set([
      ...archive.filter((w) => w.tasks.length > 0).map((w) => w.weekStart),
      currentWeekStart,
      ...allTasks.map((t) => taskWeek(t, currentWeekStart)),
    ])
  ).sort();
  const viewStart = viewWeekStart && knownWeeks.includes(viewWeekStart) ? viewWeekStart : currentWeekStart;
  const viewIndex = knownWeeks.indexOf(viewStart);
  const archivedWeek = archive.find((w) => w.weekStart === viewStart);
  // The tasks for the week being viewed: the archived copy for a past
  // week, the live list for the current or a future week.
  const viewTasks = archivedWeek
    ? archivedWeek.tasks
    : allTasks.filter((t) => taskWeek(t, currentWeekStart) === viewStart);
  const goToWeek = (index: number) => {
    const target = knownWeeks[index];
    if (!target) return;
    setViewWeekStart(target === currentWeekStart ? null : target);
  };

  // The streak as of the week being viewed: only weeks up to that week
  // count, so a past week's rewards match how the week actually ended.
  // For the current week this is the full history, as before.
  const historyForWeek = history.filter((h) => h.weekStart <= viewStart);
  const summary = buildWeeklySummary(viewTasks, rules, historyForWeek);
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
        <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3]`}>
          {t(lang, "weeklySummary")}
        </Text>
        <Text className="text-base text-gray-500 dark:text-[#A8BFA5] mt-1 mb-4">
          {t(lang, "summaryDescription")}
        </Text>
        {/* Week slider — left chevron, the week number centered, right
            chevron. A chevron is faded and untappable when there is no
            week with data in that direction. Opens on this week. */}
        <View className="flex-row items-center justify-between mb-4">
          <PressIcon
            name="chevronLeft"
            onPress={() => goToWeek(viewIndex - 1)}
            disabled={viewIndex <= 0}
            size={18}
            color="#1B2A1D"
            darkColor="#F2EDE3"
            pressableClassName={`w-10 h-10 rounded-full border border-[#A7C957] dark:border-[#2A4A2C] items-center justify-center bg-[#FAF7EC] dark:bg-[#1C3320] ${viewIndex <= 0 ? "opacity-40" : ""}`}
          />
          <Text className="text-lg font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3]">
            {t(lang, "weekNumber").replace("{n}", String(isoWeekNumber(viewStart)))}
          </Text>
          <PressIcon
            name="chevronRight"
            onPress={() => goToWeek(viewIndex + 1)}
            disabled={viewIndex < 0 || viewIndex >= knownWeeks.length - 1}
            size={18}
            color="#1B2A1D"
            darkColor="#F2EDE3"
            pressableClassName={`w-10 h-10 rounded-full border border-[#A7C957] dark:border-[#2A4A2C] items-center justify-center bg-[#FAF7EC] dark:bg-[#1C3320] ${viewIndex < 0 || viewIndex >= knownWeeks.length - 1 ? "opacity-40" : ""}`}
          />
        </View>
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
