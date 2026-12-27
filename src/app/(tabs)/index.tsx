import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, SectionList, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BarChart from "../../components/BarChart";
import BottomSheetModal from "../../components/BottomSheetModal";
import QuickAddTask from "../../components/QuickAddTask";
import TaskRow from "../../components/TaskRow";
import TaskDetailModal from "../../components/TaskDetailModal";
import { AnimatedChevron, AppIcon, PopIcon, PressIcon, usePressScale } from "../../components/AnimatedGlyph";
import { useToast } from "../../components/Toast";
import { dayShort, getLanguage, listDisplayName, localeFor, t, useLanguage } from "../../i18n/strings";
import { DEFAULT_LISTS, loadLists } from "../../storage/lists";
import { DEFAULT_PROFILE, loadProfile, type Language, type StartDay, type WeekendOption } from "../../storage/settings";
import { loadTasks, saveTasks } from "../../storage/tasks";
import { loadWeekArchive, weekEndISO, type ArchivedWeek } from "../../storage/weekArchive";
import { loadCongratulations, markCongratulationsShown, type Congratulations } from "../../storage/congratulations";
import { isoWeekNumber, rolloverTasksIfNeeded, taskWeek, weekStartISO } from "../../storage/weekHistory";
import { rescheduleReminders } from "../../utils/notifications";
import { useResponsive } from "../../utils/responsive";
import { formatWeekRange } from "../../utils/weekPdf";
import type { ListDef, Task, TaskList } from "../../types";

const initialTasks: Task[] = [
  { id: "1", title: "Submit internship application", list: "priority", done: false, completedDay: null, createdAt: "2026-12-26", updatedAt: "2026-12-26" },
  { id: "2", title: "Book driving theory test", list: "priority", done: false, completedDay: null, createdAt: "2026-12-26", updatedAt: "2026-12-26" },
  { id: "3", title: "Buy groceries", list: "todo", done: false, completedDay: null, createdAt: "2026-12-26", updatedAt: "2026-12-26" },
  { id: "4", title: "Clean the room", list: "todo", done: true, completedDay: "Sat", createdAt: "2026-12-26", updatedAt: "2026-12-26" },
  { id: "5", title: "Team meeting", list: "meeting", done: false, completedDay: null, day: "Mon", time: "10:00", createdAt: "2026-12-26", updatedAt: "2026-12-26" },
  { id: "6", title: "Drink water", list: "reminder", done: false, completedDay: null, createdAt: "2026-12-26", updatedAt: "2026-12-26" },
];

const todayDay = () => {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return days[new Date().getDay()];
};

const weekDates = (lang: Language, startDay: StartDay) => {
  const now = new Date();
  const offset =
    startDay === "sun" ? now.getDay() : startDay === "sat" ? (now.getDay() + 1) % 7 : (now.getDay() + 6) % 7;
  const start = new Date(now);
  start.setDate(now.getDate() - offset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const locale = localeFor(lang);
  const fmt = (d: Date) => d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  return `${fmt(start)} – ${fmt(end)}`;
};

// A dropdown select, same pattern as the type selector in QuickAddTask:
// a button showing "Label: value" and a menu that opens below it.
function SearchDropdown({
  label,
  valueLabel,
  open,
  onToggle,
  options,
  selectedId,
  onSelect,
}: {
  label: string;
  valueLabel: string;
  open: boolean;
  onToggle: () => void;
  options: { id: string; label: string }[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <View className="relative flex-1">
      <Pressable
        onPress={onToggle}
        className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
      >
        <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]" numberOfLines={1}>
          {label}: {valueLabel}
        </Text>
        <AnimatedChevron open={open} size={16} color="#386641" darkColor="#A8BFA5" />
      </Pressable>
      {open ? (
        <ScrollView
          style={{ maxHeight: 240 }}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          className="absolute top-full left-0 right-0 z-50 shadow-lg bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl mt-2 overflow-hidden"
        >
          {options.map((option, i) => {
            const isSelected = option.id === selectedId;
            return (
              <Pressable
                key={option.id}
                onPress={() => onSelect(option.id)}
                className={`flex-row items-center px-4 py-3 ${
                  i < options.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
                }`}
              >
                <View
                  className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
                    isSelected
                      ? "bg-[#386641] border-[#386641] dark:bg-[#A8BFA5] dark:border-[#A8BFA5]"
                      : "border-[#A7C957]"
                  }`}
                >
                  {isSelected ? (
                    <PopIcon name="check" popKey={isSelected} size={12} color="#FFFFFF" darkColor="#0F1E12" />
                  ) : null}
                </View>
                <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{option.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

export default function HomeScreen() {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [loaded, setLoaded] = useState(false);
  const [lists, setLists] = useState<ListDef[]>(DEFAULT_LISTS);
  const [startDay, setStartDay] = useState<StartDay>("mon");
  const [weekend, setWeekend] = useState<WeekendOption>("sat-sun");
  const [weekendCustomDays, setWeekendCustomDays] = useState<number[]>([6, 0]);
  const [archive, setArchive] = useState<ArchivedWeek[]>([]);
  // The week being viewed (ISO week start), or null for the current week.
  const [viewWeekStart, setViewWeekStart] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [greetName, setGreetName] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"add" | "search">("add");
  // The task open in the detail modal (its id), or null when the modal
  // is closed. Tapping a task opens the modal instead of navigating to
  // the old task/[id] page.
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  // The congratulations summary for a week that ended with the first
  // rule met (0 tasks left) — shown once when the app opens in the new
  // week, then dismissed.
  const [congrats, setCongrats] = useState<Congratulations | null>(null);
  const congratsCheckedRef = useRef(false);
  // Scroll to the top whenever this tab is revisited (see the focus
  // effect below) — the list is virtualized, so the ref is a SectionList.
  const listRef = useRef<SectionList>(null);
  const [searchGroup, setSearchGroup] = useState<string | null>(null);
  const [searchDone, setSearchDone] = useState<"all" | "done" | "todo">("all");
  const [searchSort, setSearchSort] = useState<"newest" | "oldest" | "az">("newest");
  const [searchMenu, setSearchMenu] = useState<"group" | "done" | "sort" | null>(null);
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  // Responsive sizing (breakpoints, content width, font sizes) that
  // re-renders when the window size changes (rotate, fold/unfold).
  const resp = useResponsive();
  const lang = useLanguage();
  const { showToast } = useToast();
  // Press-scale for the Add/Search grid buttons, so the icon inside each
  // button shrinks while it is pressed.
  const addPress = usePressScale();
  const searchPress = usePressScale();

  const refresh = useCallback(async () => {
    const [savedTasks, savedLists, savedProfile, savedArchive] = await Promise.all([
      loadTasks(),
      loadLists(),
      loadProfile(),
      loadWeekArchive(),
    ]);
    const start = savedProfile?.startDay ?? "mon";
    const thisStart = weekStartISO(new Date(), start);
    // New week? Archive the old week and copy its incomplete tasks over.
    // Otherwise keep tasks.
    const rolled = await rolloverTasksIfNeeded(savedTasks ?? [], start);
    // Tasks saved before the week field existed belong to the current week.
    const migrated = rolled.tasks.map((t) => (t.week ? t : { ...t, week: thisStart }));
    setTasks(migrated);
    setArchive(savedArchive ?? []);
    // A rollover moves the view back to the new current week.
    if (rolled.rolledOver) setViewWeekStart(null);
    if (savedLists) setLists(savedLists);
    if (savedProfile) setStartDay(savedProfile.startDay);
    setWeekend(savedProfile?.weekend ?? "sat-sun");
    setWeekendCustomDays(savedProfile?.weekendCustomDays ?? [6, 0]);
    const prof = savedProfile ?? DEFAULT_PROFILE;
    setGreetName(prof.nickname.trim() || prof.fullName.trim() || "");
    // Reminders only ever cover the current week's tasks.
    const currentWeekTasks = migrated.filter((t) => taskWeek(t, thisStart) === thisStart);
    return { tasks: migrated, currentWeekTasks, profile: savedProfile ?? DEFAULT_PROFILE };
  }, []);

  // Show a saved congratulations summary once — the first time the app
  // opens in a new week after a week ended with the first rule met.
  // It is marked shown before displaying it, so it never repeats.
  const checkCongratulations = useCallback(async () => {
    if (congratsCheckedRef.current) return;
    congratsCheckedRef.current = true;
    const saved = await loadCongratulations();
    const pending = saved.find((c) => !c.shown);
    if (!pending) return;
    await markCongratulationsShown(pending.weekStart);
    setCongrats(pending);
  }, []);

  // Load saved tasks and lists once when the screen first opens.
  useEffect(() => {
    (async () => {
      const { currentWeekTasks, profile } = await refresh();
      setLoaded(true);
      await rescheduleReminders(currentWeekTasks, profile, lang);
    })();
  }, [refresh, lang]);

  // Reload tasks and lists whenever this tab gains focus (e.g. after
  // changing lists on the Lists tab), so nothing stale is shown or saved.
  // The reminders are re-scheduled from the fresh tasks each time.
  useFocusEffect(
    useCallback(() => {
      refresh().then(({ currentWeekTasks, profile }) => {
        rescheduleReminders(currentWeekTasks, profile, lang);
        // The refresh may have rolled the week over and saved a
        // congratulations summary — show it once, if there is one.
        checkCongratulations();
      });
    }, [refresh, lang, checkCongratulations])
  );

  // Revisiting this tab always opens it from the top: the list scrolls
  // back to offset 0 instead of staying where it was left. This only
  // moves the scroll position — the search text and filters are untouched
  // (search lives in the sheet, not in this list).
  // NOTE: SectionList has no scrollToOffset (that is a FlatList method) —
  // scroll the underlying ScrollView to the top instead. getScrollResponder
  // returns the ScrollView, which has scrollTo. The guards keep this a
  // no-op (never a crash) if the list is not mounted yet.
  useFocusEffect(
    useCallback(() => {
      listRef.current?.getScrollResponder()?.scrollTo?.({ x: 0, y: 0, animated: false });
    }, [])
  );

  // Save tasks on the phone every time they change (after the first load).
  // A failed save is reported with an error toast.
  useEffect(() => {
    if (loaded) {
      saveTasks(tasks).then((ok) => {
        if (!ok) showToast(t(getLanguage(), "saveFailed"), "error");
      });
    }
  }, [tasks, loaded]);

  // Stable handler refs, so the memoized TaskRow only re-renders when
  // its own task changes.
  const toggleTask = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const done = !t.done;
        return { ...t, done, completedDay: done ? todayDay() : null, updatedAt: new Date().toISOString() };
      })
    );
  }, []);

  const deleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Tapping a task opens it in the detail modal over this page — no
  // navigation, no "Do you want to continue?" prompt any more. (The
  // old task/[id] page is left in place, unused.)
  const openTask = useCallback((id: string) => {
    setDetailTaskId(id);
  }, []);

  // Saving from the modal: replace the task in this page's state (the
  // save effect persists it) and close the modal. Marking it done in
  // the modal also stamps the day it was ticked off, as the list
  // toggle does; unticking clears it again.
  const saveDetailTask = useCallback(
    (updated: Task) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === updated.id
            ? { ...updated, updatedAt: new Date().toISOString(), completedDay: updated.done ? t.completedDay ?? todayDay() : null }
            : t
        )
      );
      setDetailTaskId(null);
      showToast(t(lang, "taskUpdated"), "success");
    },
    [lang, showToast]
  );

  // Deleting from the modal (after its own confirmation): remove the
  // task and close the modal.
  const deleteDetailTask = useCallback(
    (id: string) => {
      deleteTask(id);
      setDetailTaskId(null);
    },
    [deleteTask]
  );

  const addTask = (title: string, list: TaskList, day?: string, time?: string, priority?: number, remindTime?: string, week?: string, note?: string) => {
    const now = new Date().toISOString();
    const newTask: Task = {
      id: Date.now().toString(),
      title,
      list,
      done: false,
      completedDay: null,
      week: week ?? weekStartISO(new Date(), startDay),
      day,
      time,
      priority,
      remindTime,
      note,
      // Creation is also an update: createdAt and updatedAt both store
      // the full timestamp (with time), so the modal's "Created" and
      // "Updated" rows show the real time the task was made.
      createdAt: now,
      updatedAt: now,
    };
    setTasks((prev) => [...prev, newTask]);
  };

  const closeModal = () => {
    setModalOpen(false);
    // Search lives only in the sheet — reset it so reopening starts fresh
    // and the front page is never affected.
    setSearchQuery("");
    setSearchGroup(null);
    setSearchDone("all");
    setSearchSort("newest");
    setSearchMenu(null);
  };

  const addTaskAndClose = (title: string, list: TaskList, day?: string, time?: string, priority?: number, remindTime?: string, week?: string, note?: string) => {
    addTask(title, list, day, time, priority, remindTime, week, note);
    closeModal();
    showToast(t(lang, "taskAdded"), "success");
  };

  const greetingWord = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return t(lang, "goodMorning");
    if (hour >= 12 && hour < 17) return t(lang, "goodAfternoon");
    if (hour >= 17 && hour < 21) return t(lang, "goodEvening");
    return t(lang, "goodNight");
  };

  const greeting = greetName
    ? t(lang, "greetingName").replace("{greeting}", greetingWord()).replace("{name}", greetName)
    : t(lang, "greetingOnly").replace("{greeting}", greetingWord());

  const visibleLists = lists.filter((l) => l.visible);

  // Week navigation: the weeks we know about — archived past weeks, the
  // current week, and any future weeks that have tasks saved under them.
  const currentWeekStart = weekStartISO(new Date(), startDay);
  const knownWeeks = Array.from(
    new Set([
      ...archive.map((w) => w.weekStart),
      currentWeekStart,
      ...tasks.map((t) => taskWeek(t, currentWeekStart)),
    ])
  ).sort();
  const viewStart = viewWeekStart && knownWeeks.includes(viewWeekStart) ? viewWeekStart : currentWeekStart;
  const viewIndex = knownWeeks.indexOf(viewStart);
  const isCurrentWeek = viewStart === currentWeekStart;
  const archivedWeek = archive.find((w) => w.weekStart === viewStart);
  // Past weeks are a record (view-only); the current and future weeks are
  // fully editable. Tasks without a week field belong to the current week.
  const viewTasks = archivedWeek
    ? archivedWeek.tasks
    : tasks.filter((t) => taskWeek(t, currentWeekStart) === viewStart);
  const isReadOnly = Boolean(archivedWeek);

  const goToWeek = (index: number) => {
    const target = knownWeeks[index];
    if (!target) return;
    setSelectedDay(null);
    setViewWeekStart(target === currentWeekStart ? null : target);
  };

  const pageTasks = viewTasks.filter((t) => visibleLists.some((l) => l.id === t.list));

  const doneCount = pageTasks.filter((t) => t.done).length;
  const totalCount = pageTasks.length;
  const progress = totalCount === 0 ? 0 : doneCount / totalCount;

  const query = searchQuery.trim().toLowerCase();
  // The front page only honours the chart's day filter — search lives
  // entirely inside the search sheet and never touches this list.
  const visibleTasks = pageTasks.filter((t) => {
    return !selectedDay || (t.done && t.completedDay === selectedDay);
  });

  // One section per visible list that has tasks this week, for the
  // virtualized SectionList below (only visible rows are rendered,
  // which is the memory win for long lists). A list with no tasks in
  // the viewed week is hidden entirely — no heading, no "No tasks yet"
  // line. With a day filter active, a list with no completed tasks
  // that day is skipped too.
  const sections = visibleLists
    .map((list) => {
      const listTasks = visibleTasks.filter((t) => t.list === list.id);
      const totalInList = viewTasks.filter((x) => x.list === list.id).length;
      return { list, data: listTasks, totalInList };
    })
    .filter((s) => s.totalInList > 0 && !(selectedDay && s.data.length === 0));

  // Search results (sheet only): a flat list, live as you type, matching
  // the title and respecting the group and done filters, then sorted. An
  // empty query shows the hint text instead of results.
  const searchResults = query
    ? pageTasks
        .filter((t) => {
          const matchesTitle = t.title.toLowerCase().includes(query);
          const matchesGroup = !searchGroup || t.list === searchGroup;
          const matchesDone =
            searchDone === "all" || (searchDone === "done" ? t.done : !t.done);
          return matchesTitle && matchesGroup && matchesDone;
        })
        .sort((a, b) => {
          if (searchSort === "az")
            return a.title.localeCompare(b.title, localeFor(lang), { sensitivity: "base" });
          // Tasks are appended, so a later position in the array is newer.
          const ai = tasks.indexOf(a);
          const bi = tasks.indexOf(b);
          return searchSort === "newest" ? bi - ai : ai - bi;
        })
    : [];

  const searchGroupList = searchGroup ? lists.find((l) => l.id === searchGroup) : undefined;
  const searchGroupLabel = searchGroupList ? listDisplayName(searchGroupList, lang) : t(lang, "all");
  const searchDoneLabel =
    searchDone === "all" ? t(lang, "all") : searchDone === "done" ? t(lang, "done") : t(lang, "toDo");
  const searchSortLabel =
    searchSort === "newest"
      ? t(lang, "newestFirst")
      : searchSort === "oldest"
        ? t(lang, "oldestFirst")
        : t(lang, "alphabetical");

  // The task shown in the detail modal, if one is open.
  const detailTask = detailTaskId ? tasks.find((t) => t.id === detailTaskId) ?? null : null;
  const detailList = detailTask ? lists.find((l) => l.id === detailTask.list) : undefined;

  return (
    <View
      className="flex-1 bg-[#F2E8CF] dark:bg-[#0F1E12]"
      style={{ paddingTop: Math.max(48, insets.top + 12) }}
    >
      <SectionList
        ref={listRef}
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TaskRow
            task={item}
            onToggle={toggleTask}
            onOpen={openTask}
            readOnly={isReadOnly}
          />
        )}
        renderSectionHeader={({ section }) => (
          <Text className="text-lg font-nunito-semibold mt-4 mb-2 text-[#1B2A1D] dark:text-[#F2EDE3]">
            {listDisplayName(section.list, lang)}
          </Text>
        )}
        ListHeaderComponent={
          <>
      <Text className={`${resp.greetingClass} font-nunito-bold mb-2.5 text-[#1B2A1D] dark:text-[#F2EDE3]`}>{greeting}</Text>
      {/* Week header — title + date on the left, week-nav arrows at the
          right-center. Current week shows "This week" with a "Week N" pill
          badge; other weeks just show "Week N". */}
      <View className="flex-row items-center justify-between mb-4">
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3]`}>
              {isCurrentWeek
                ? t(lang, "thisWeek")
                : t(lang, "weekNumber").replace("{n}", String(isoWeekNumber(viewStart)))}
            </Text>
            {isCurrentWeek ? (
              <View className="rounded-full bg-[#A7C957] dark:bg-[#2A4A2C] px-2.5 py-1">
                <Text className="text-xs font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3]">
                  {t(lang, "weekNumber").replace("{n}", String(isoWeekNumber(viewStart)))}
                </Text>
              </View>
            ) : null}
          </View>
          <Text className="text-gray-500 dark:text-[#A8BFA5]">
            {isCurrentWeek
              ? weekDates(lang, startDay)
              : formatWeekRange(viewStart, weekEndISO(viewStart), lang)}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <PressIcon
            name="chevronLeft"
            onPress={() => goToWeek(viewIndex - 1)}
            disabled={viewIndex <= 0}
            size={18}
            color="#1B2A1D"
            darkColor="#F2EDE3"
            pressableClassName={`w-10 h-10 rounded-full border border-[#A7C957] dark:border-[#2A4A2C] items-center justify-center bg-[#FAF7EC] dark:bg-[#1C3320] ${viewIndex <= 0 ? "opacity-40" : ""}`}
          />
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
      </View>
      {isReadOnly ? (
        <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-2">{t(lang, "viewOnly")}</Text>
      ) : null}

      <View className="flex-row items-center justify-between mb-1">
        <Text className="text-[#1B2A1D] dark:text-[#F2EDE3]">{t(lang, "weeklyGoal")}</Text>
        <Text className="text-[#1B2A1D] dark:text-[#F2EDE3] font-nunito-semibold">
          {doneCount} / {totalCount}
        </Text>
      </View>
      <View className="h-2 bg-[#A7C957] dark:bg-[#2A4A2C] rounded-full mb-4 overflow-hidden">
        <View
          style={{ width: `${progress * 100}%` }}
          className="h-full bg-[#386641] dark:bg-[#A8BFA5] rounded-full"
        />
      </View>

      {isReadOnly ? null : (
      <View className="flex-row gap-2 mb-4">
        <Pressable
          onPress={() => {
            setModalMode("add");
            setModalOpen(true);
          }}
          onPressIn={addPress.onPressIn}
          onPressOut={addPress.onPressOut}
          className="flex-1 bg-[#386641] dark:bg-[#A8BFA5] rounded-2xl py-4 items-center justify-center"
        >
          <Animated.View style={{ transform: [{ scale: addPress.scale }] }}>
            <AppIcon name="plus" size={24} color="#FFFFFF" darkColor="#0F1E12" />
          </Animated.View>
          <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold mt-1">{t(lang, "addTask")}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setModalMode("search");
            setModalOpen(true);
          }}
          onPressIn={searchPress.onPressIn}
          onPressOut={searchPress.onPressOut}
          className="flex-1 bg-[#386641] dark:bg-[#A8BFA5] rounded-2xl py-4 items-center justify-center"
        >
          <Animated.View style={{ transform: [{ scale: searchPress.scale }] }}>
            <AppIcon name="search" size={24} color="#FFFFFF" darkColor="#0F1E12" />
          </Animated.View>
          <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold mt-1">{t(lang, "searchTask")}</Text>
        </Pressable>
      </View>
      )}

      <Text className="text-lg font-nunito-semibold mb-2 text-[#1B2A1D] dark:text-[#F2EDE3]">{t(lang, "doneThisWeek")}</Text>
      <BarChart tasks={pageTasks} selectedDay={selectedDay} onSelectDay={setSelectedDay} weekend={weekend} weekendCustomDays={weekendCustomDays} />

      {selectedDay ? (
        <Pressable
          onPress={() => setSelectedDay(null)}
          className="self-start bg-[#FAF7EC] dark:bg-[#2A4A2C] border border-[#A7C957] dark:border-[#2A4A2C] rounded-full px-3 py-1 mt-3 mb-1"
        >
          <Text className="text-[#386641] dark:text-[#F2EDE3]">
            {t(lang, "showingDay").replace("{day}", dayShort(selectedDay, lang))} ✕
          </Text>
        </Pressable>
      ) : null}
          </>
        }
        // No tasks at all this week: a single empty state instead of
        // empty list sections — a message with an "Add a task" button
        // that opens the same Add sheet as the + button. Only when the
        // week truly has no tasks (a day filter hiding everything does
        // not count). Read-only (archived) weeks show the message only.
        ListEmptyComponent={
          totalCount === 0 ? (
            <View className="items-center mt-6">
              <Text className="text-base text-gray-500 dark:text-[#A8BFA5] text-center">{t(lang, "emptyWeek")}</Text>
              {isReadOnly ? null : (
                <Pressable
                  onPress={() => {
                    setModalMode("add");
                    setModalOpen(true);
                  }}
                  className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-6 py-3 mt-4"
                >
                  <Text className="text-white dark:text-[#0F1E12] text-base font-nunito-semibold">{t(lang, "addTaskTitle")}</Text>
                </Pressable>
              )}
            </View>
          ) : null
        }
        stickySectionHeadersEnabled={false}
        removeClippedSubviews
        className={`flex-1 ${resp.padClass}`}
        style={resp.contentStyle}
        contentContainerStyle={{ paddingBottom: 24 }}
      />
      {/* Add task — QuickAddTask owns its own sheet now, so the Add
          button can sit in the sheet footer (pinned to the bottom)
          instead of at the end of the scrolling fields. */}
      <QuickAddTask
        visible={modalOpen && modalMode === "add"}
        onClose={closeModal}
        onAdd={addTaskAndClose}
        existingTitles={tasks.map((t) => t.title)}
        lists={visibleLists.map((l) => ({ id: l.id, name: listDisplayName(l, lang), kind: l.kind }))}
        startDay={startDay}
        defaultWeek={viewStart}
      />
      <BottomSheetModal
        visible={modalOpen && modalMode === "search"}
        onClose={closeModal}
        hasDropdown
        // The search input + filters are the fixed header: they stay
        // visible while typing and only the results below scroll, so the
        // view no longer jumps and hides the input on every keystroke.
        header={
          <View>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder={t(lang, "searchPlaceholder")}
                placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
                className={`bg-[#F2E8CF] dark:bg-[#0F1E12] rounded-2xl px-4 py-3 text-base border text-[#1B2A1D] dark:text-[#F2EDE3] ${
                  searchFocused ? "border-[#386641] dark:border-[#A8BFA5]" : "border-[#A7C957] dark:border-[#2A4A2C]"
                }`}
              />

              {/* Filters: Group + Done dropdowns */}
              <View className="flex-row gap-2 mt-3">
                <SearchDropdown
                  label={t(lang, "list")}
                  valueLabel={searchGroupLabel}
                  open={searchMenu === "group"}
                  onToggle={() => setSearchMenu(searchMenu === "group" ? null : "group")}
                  options={[
                    { id: "all", label: t(lang, "all") },
                    ...visibleLists.map((l) => ({ id: l.id, label: listDisplayName(l, lang) })),
                  ]}
                  selectedId={searchGroup ?? "all"}
                  onSelect={(id) => {
                    setSearchGroup(id === "all" ? null : id);
                    setSearchMenu(null);
                  }}
                />
                <SearchDropdown
                  label={t(lang, "status")}
                  valueLabel={searchDoneLabel}
                  open={searchMenu === "done"}
                  onToggle={() => setSearchMenu(searchMenu === "done" ? null : "done")}
                  options={[
                    { id: "all", label: t(lang, "all") },
                    { id: "done", label: t(lang, "done") },
                    { id: "todo", label: t(lang, "toDo") },
                  ]}
                  selectedId={searchDone}
                  onSelect={(id) => {
                    setSearchDone(id as "all" | "done" | "todo");
                    setSearchMenu(null);
                  }}
                />
              </View>

              {/* Sort: Newest first / Oldest first / A–Z */}
              <View className="flex-row gap-2 mt-2">
                <SearchDropdown
                  label={t(lang, "sortBy")}
                  valueLabel={searchSortLabel}
                  open={searchMenu === "sort"}
                  onToggle={() => setSearchMenu(searchMenu === "sort" ? null : "sort")}
                  options={[
                    { id: "newest", label: t(lang, "newestFirst") },
                    { id: "oldest", label: t(lang, "oldestFirst") },
                    { id: "az", label: t(lang, "alphabetical") },
                  ]}
                  selectedId={searchSort}
                  onSelect={(id) => {
                    setSearchSort(id as "newest" | "oldest" | "az");
                    setSearchMenu(null);
                  }}
                />
              </View>
            </View>
        }
      >
        <View>
          {/* Results: flat list, no grouping — each row shows its group */}
          <View className="mt-3">
            {!query ? (
              <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] text-center mt-2">{t(lang, "searchHint")}</Text>
            ) : searchResults.length === 0 ? (
              <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] text-center mt-2">
                {t(lang, "noMatch").replace("{query}", searchQuery)}
              </Text>
            ) : (
              searchResults.map((task) => {
                const list = lists.find((l) => l.id === task.list);
                return (
                  <TaskRow
                    key={task.id}
                    task={task}
                    groupName={list ? listDisplayName(list, lang) : undefined}
                    onToggle={toggleTask}
                    onOpen={openTask}
                  />
                );
              })
            )}
          </View>
        </View>
      </BottomSheetModal>
      {/* Congratulations summary — shown once when a week ends with the
          first rule met (0 tasks left). */}
      <BottomSheetModal visible={congrats !== null} onClose={() => setCongrats(null)}>
        {congrats ? (
          <View className="items-center px-2 pb-2">
            <Text className="text-2xl font-nunito-bold text-[#386641] dark:text-[#A7C957] text-center">
              {t(lang, "congratsTitle")}
            </Text>
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] text-center mt-2">
              {t(lang, "congratsMessage")}
            </Text>
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] text-center mt-3">
              {t(lang, "ofDone").replace("{done}", String(congrats.done)).replace("{total}", String(congrats.total))}
            </Text>
            {congrats.perfect ? (
              <Text className="text-sm text-[#386641] dark:text-[#A7C957] mt-1">{t(lang, "summaryPerfect")}</Text>
            ) : null}
            {congrats.rewardText ? (
              <Text className="text-base font-nunito-semibold text-[#386641] dark:text-[#A7C957] text-center mt-3">
                {congrats.rewardText}
              </Text>
            ) : null}
            <Pressable onPress={() => setCongrats(null)} className="bg-[#386641] rounded-full px-6 py-3 mt-5">
              <Text className="text-white text-base font-nunito-semibold">{t(lang, "done")}</Text>
            </Pressable>
          </View>
        ) : null}
      </BottomSheetModal>
      {/* Task detail modal — tapping a task (in the list or in search
          results) opens its details in this bottom sheet over the Week
          page, instead of navigating to the old task/[id] page.
          Dismissing it (swipe down, tap outside, drag handle) returns
          to this list as it was. The old task/[id].tsx page is left in
          place, unused. */}
      <TaskDetailModal
        task={detailTask}
        listName={detailList ? listDisplayName(detailList, lang) : undefined}
        lists={visibleLists.map((l) => ({ id: l.id, name: listDisplayName(l, lang), kind: l.kind }))}
        startDay={startDay}
        onClose={() => setDetailTaskId(null)}
        onToggleDone={toggleTask}
        onSave={saveDetailTask}
        onDelete={deleteDetailTask}
      />
    </View>
  );
}
