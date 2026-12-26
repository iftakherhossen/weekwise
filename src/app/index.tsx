import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import AddMeetingInput from "../components/AddMeetingInput";
import AddTaskInput from "../components/AddTaskInput";
import BarChart from "../components/BarChart";
import QuickAddTask from "../components/QuickAddTask";
import TaskRow from "../components/TaskRow";
import { dayShort, listDisplayName, localeFor, t, useLanguage } from "../i18n/strings";
import { DEFAULT_LISTS, loadLists } from "../storage/lists";
import { DEFAULT_PROFILE, loadProfile, type Language, type StartDay } from "../storage/settings";
import { loadTasks, saveTasks } from "../storage/tasks";
import { rolloverTasksIfNeeded } from "../storage/weekHistory";
import { rescheduleReminders } from "../utils/notifications";
import type { ListDef, Task, TaskList } from "../types";

const initialTasks: Task[] = [
  { id: "1", title: "Submit internship application", list: "priority", done: false, completedDay: null, createdAt: "2026-12-26" },
  { id: "2", title: "Book driving theory test", list: "priority", done: false, completedDay: null, createdAt: "2026-12-26" },
  { id: "3", title: "Buy groceries", list: "todo", done: false, completedDay: null, createdAt: "2026-12-26" },
  { id: "4", title: "Clean the room", list: "todo", done: true, completedDay: "Sat", createdAt: "2026-12-26" },
  { id: "5", title: "Team meeting", list: "meeting", done: false, completedDay: null, day: "Mon", time: "10:00", createdAt: "2026-12-26" },
  { id: "6", title: "Drink water", list: "reminder", done: false, completedDay: null, createdAt: "2026-12-26" },
];

const todayDay = () => {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return days[new Date().getDay()];
};

const weekDates = (lang: Language, startDay: StartDay) => {
  const now = new Date();
  const offset = startDay === "sun" ? now.getDay() : (now.getDay() + 6) % 7;
  const start = new Date(now);
  start.setDate(now.getDate() - offset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const locale = localeFor(lang);
  const fmt = (d: Date) => d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  return `${fmt(start)} – ${fmt(end)}`;
};

export default function HomeScreen() {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [loaded, setLoaded] = useState(false);
  const [lists, setLists] = useState<ListDef[]>(DEFAULT_LISTS);
  const [startDay, setStartDay] = useState<StartDay>("mon");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const { colorScheme } = useColorScheme();
  const lang = useLanguage();
  const router = useRouter();

  const refresh = useCallback(async () => {
    const [savedTasks, savedLists, savedProfile] = await Promise.all([
      loadTasks(),
      loadLists(),
      loadProfile(),
    ]);
    const start = savedProfile?.startDay ?? "mon";
    // New week? Archive the old week and start fresh. Otherwise keep tasks.
    const rolled = await rolloverTasksIfNeeded(savedTasks ?? [], start);
    setTasks(rolled.tasks);
    if (savedLists) setLists(savedLists);
    if (savedProfile) setStartDay(savedProfile.startDay);
    return { tasks: rolled.tasks, profile: savedProfile ?? DEFAULT_PROFILE };
  }, []);

  // Load saved tasks and lists once when the screen first opens.
  useEffect(() => {
    (async () => {
      const { tasks: loadedTasks, profile } = await refresh();
      setLoaded(true);
      await rescheduleReminders(loadedTasks, profile, lang);
    })();
  }, [refresh, lang]);

  // Reload tasks and lists whenever this tab gains focus (e.g. after
  // changing lists on the Lists tab), so nothing stale is shown or saved.
  // The reminders are re-scheduled from the fresh tasks each time.
  useFocusEffect(
    useCallback(() => {
      refresh().then(({ tasks: loadedTasks, profile }) =>
        rescheduleReminders(loadedTasks, profile, lang)
      );
    }, [refresh, lang])
  );

  // Save tasks on the phone every time they change (after the first load).
  useEffect(() => {
    if (loaded) saveTasks(tasks);
  }, [tasks, loaded]);

  const toggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const done = !t.done;
        return { ...t, done, completedDay: done ? todayDay() : null };
      })
    );
  };

  const deleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const addTask = (title: string, list: TaskList, day?: string, time?: string) => {
    const newTask: Task = {
      id: Date.now().toString(),
      title,
      list,
      done: false,
      completedDay: null,
      day,
      time,
      createdAt: new Date().toISOString().split("T")[0],
    };
    setTasks((prev) => [...prev, newTask]);
  };

  const visibleLists = lists.filter((l) => l.visible);
  const pageTasks = tasks.filter((t) => visibleLists.some((l) => l.id === t.list));

  const doneCount = pageTasks.filter((t) => t.done).length;
  const totalCount = pageTasks.length;
  const progress = totalCount === 0 ? 0 : doneCount / totalCount;

  const query = searchQuery.trim().toLowerCase();
  const visibleTasks = pageTasks.filter((t) => {
    const matchesDay = !selectedDay || (t.done && t.completedDay === selectedDay);
    const matchesSearch = !query || t.title.toLowerCase().includes(query);
    return matchesDay && matchesSearch;
  });

  const titlesFor = (list: TaskList) =>
    tasks.filter((t) => t.list === list).map((t) => t.title);

  return (
    <ScrollView
      className="flex-1 bg-[#EDEDE9] dark:bg-[#2B2D42] px-4 pt-12"
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      <Text className="text-2xl font-bold text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "thisWeek")}</Text>
      <Text className="text-gray-500 dark:text-[#8FAE7A] mb-4">{weekDates(lang, startDay)}</Text>

      <Text className="text-[#2B2D42] dark:text-[#EDEDE9] mb-1">
        {t(lang, "ofDone").replace("{done}", String(doneCount)).replace("{total}", String(totalCount))}
      </Text>
      <View className="h-2 bg-[#8FAE7A] dark:bg-[#3A5A40] rounded-full mb-4 overflow-hidden">
        <View
          style={{ width: `${progress * 100}%` }}
          className="h-full bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full"
        />
      </View>

      <QuickAddTask
        onAdd={addTask}
        existingTitles={tasks.map((t) => t.title)}
        lists={visibleLists.map((l) => ({ id: l.id, name: listDisplayName(l, lang) }))}
      />

      <TextInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        onFocus={() => setSearchFocused(true)}
        onBlur={() => setSearchFocused(false)}
        placeholder={t(lang, "searchPlaceholder")}
        placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
        className={`bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 py-3 mb-4 text-base border text-[#2B2D42] dark:text-[#EDEDE9] ${
          searchFocused ? "border-[#0F3D2E] dark:border-[#8FAE7A]" : "border-[#8FAE7A] dark:border-[#3A5A40]"
        }`}
      />

      <Text className="text-lg font-semibold mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "doneThisWeek")}</Text>
      <BarChart tasks={pageTasks} selectedDay={selectedDay} onSelectDay={setSelectedDay} />

      {selectedDay ? (
        <Pressable
          onPress={() => setSelectedDay(null)}
          className="self-start bg-white dark:bg-[#3A5A40] border border-[#8FAE7A] dark:border-[#3A5A40] rounded-full px-3 py-1 mt-3 mb-1"
        >
          <Text className="text-[#0F3D2E] dark:text-[#EDEDE9]">
            {t(lang, "showingDay").replace("{day}", dayShort(selectedDay, lang))} ✕
          </Text>
        </Pressable>
      ) : null}

      {query && visibleTasks.length === 0 ? (
        <Text className="text-gray-500 dark:text-[#8FAE7A] text-center mt-4">
          {t(lang, "noMatch").replace("{query}", searchQuery)}
        </Text>
      ) : null}

      {visibleLists.map((list) => {
        const listTasks = visibleTasks.filter((t) => t.list === list.id);
        const displayName = listDisplayName(list, lang);
        return (
          <View key={list.id}>
            <Text className="text-lg font-semibold mt-4 mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">
              {displayName}
            </Text>
            {listTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onToggle={toggleTask}
                onDelete={deleteTask}
                onOpen={(id) => router.push(`/task/${id}`)}
              />
            ))}
            {selectedDay ? null : list.kind === "dated" ? (
              <AddMeetingInput
                onAdd={addTask}
                list={list.id}
                placeholder={t(lang, "addToList").replace("{name}", displayName)}
              />
            ) : (
              <AddTaskInput
                list={list.id}
                onAdd={addTask}
                placeholder={t(lang, "addToList").replace("{name}", displayName)}
                existingTitles={titlesFor(list.id)}
              />
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}
