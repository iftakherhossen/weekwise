import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import AddMeetingInput from "../components/AddMeetingInput";
import AddTaskInput from "../components/AddTaskInput";
import BarChart from "../components/BarChart";
import QuickAddTask from "../components/QuickAddTask";
import TaskRow from "../components/TaskRow";
import { saveTheme } from "../storage/settings";
import { loadTasks, saveTasks } from "../storage/tasks";
import type { Task, TaskList } from "../types";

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

const weekDates = () => {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7; // days since Monday
  const monday = new Date(now);
  monday.setDate(now.getDate() - mondayOffset);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `Mon ${fmt(monday)} – Sun ${fmt(sunday)}`;
};

export default function HomeScreen() {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [loaded, setLoaded] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const { colorScheme, setColorScheme } = useColorScheme();

  // Load saved tasks once when the screen first opens.
  useEffect(() => {
    (async () => {
      const saved = await loadTasks();
      if (saved) setTasks(saved);
      setLoaded(true);
    })();
  }, []);

  // Save tasks on the phone every time they change (after the first load).
  useEffect(() => {
    if (loaded) saveTasks(tasks);
  }, [tasks, loaded]);

  const toggleTheme = () => {
    const next = colorScheme === "dark" ? "light" : "dark";
    setColorScheme(next);
    saveTheme(next);
  };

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

  const doneCount = tasks.filter((t) => t.done).length;
  const totalCount = tasks.length;
  const progress = totalCount === 0 ? 0 : doneCount / totalCount;

  const query = searchQuery.trim().toLowerCase();
  const visibleTasks = tasks.filter((t) => {
    const matchesDay = !selectedDay || (t.done && t.completedDay === selectedDay);
    const matchesSearch = !query || t.title.toLowerCase().includes(query);
    return matchesDay && matchesSearch;
  });

  const titlesFor = (list: TaskList) =>
    tasks.filter((t) => t.list === list).map((t) => t.title);

  const priorities = visibleTasks.filter((t) => t.list === "priority");
  const todos = visibleTasks.filter((t) => t.list === "todo");
  const meetings = visibleTasks.filter((t) => t.list === "meeting");
  const reminders = visibleTasks.filter((t) => t.list === "reminder");

  return (
    <ScrollView
      className="flex-1 bg-[#EDEDE9] dark:bg-[#2B2D42] px-4 pt-12"
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      <View className="flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-[#2B2D42] dark:text-[#EDEDE9]">This week</Text>
        <Pressable
          onPress={toggleTheme}
          className="bg-white dark:bg-[#0F3D2E] border border-[#8FAE7A] dark:border-[#3A5A40] rounded-full w-10 h-10 items-center justify-center"
        >
          <Text className="text-lg">{colorScheme === "dark" ? "☀️" : "🌙"}</Text>
        </Pressable>
      </View>
      <Text className="text-gray-500 dark:text-[#8FAE7A] mb-4">{weekDates()}</Text>

      <Text className="text-[#2B2D42] dark:text-[#EDEDE9] mb-1">
        {doneCount} of {totalCount} done
      </Text>
      <View className="h-2 bg-[#8FAE7A] dark:bg-[#3A5A40] rounded-full mb-4 overflow-hidden">
        <View
          style={{ width: `${progress * 100}%` }}
          className="h-full bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full"
        />
      </View>

      <QuickAddTask onAdd={addTask} existingTitles={tasks.map((t) => t.title)} />

      <TextInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        onFocus={() => setSearchFocused(true)}
        onBlur={() => setSearchFocused(false)}
        placeholder="Search tasks..."
        placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
        className={`bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 py-3 mb-4 text-base border text-[#2B2D42] dark:text-[#EDEDE9] ${
          searchFocused ? "border-[#0F3D2E] dark:border-[#8FAE7A]" : "border-[#8FAE7A] dark:border-[#3A5A40]"
        }`}
      />

      <Text className="text-lg font-semibold mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">Done this week</Text>
      <BarChart tasks={tasks} selectedDay={selectedDay} onSelectDay={setSelectedDay} />

      {selectedDay ? (
        <Pressable
          onPress={() => setSelectedDay(null)}
          className="self-start bg-white dark:bg-[#3A5A40] border border-[#8FAE7A] dark:border-[#3A5A40] rounded-full px-3 py-1 mt-3 mb-1"
        >
          <Text className="text-[#0F3D2E] dark:text-[#EDEDE9]">Showing tasks done on {selectedDay} ✕</Text>
        </Pressable>
      ) : null}

      {query && visibleTasks.length === 0 ? (
        <Text className="text-gray-500 dark:text-[#8FAE7A] text-center mt-4">
          No tasks match "{searchQuery}"
        </Text>
      ) : null}

      <Text className="text-lg font-semibold mt-4 mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">Priorities</Text>
      {priorities.map((task) => (
        <TaskRow key={task.id} task={task} onToggle={toggleTask} onDelete={deleteTask} />
      ))}
      {selectedDay ? null : (
        <AddTaskInput
          list="priority"
          onAdd={addTask}
          placeholder="Add a priority..."
          existingTitles={titlesFor("priority")}
        />
      )}

      <Text className="text-lg font-semibold mt-4 mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">To-do</Text>
      {todos.map((task) => (
        <TaskRow key={task.id} task={task} onToggle={toggleTask} onDelete={deleteTask} />
      ))}
      {selectedDay ? null : (
        <AddTaskInput
          list="todo"
          onAdd={addTask}
          placeholder="Add a task..."
          existingTitles={titlesFor("todo")}
        />
      )}

      <Text className="text-lg font-semibold mt-4 mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">Meetings</Text>
      {meetings.map((task) => (
        <TaskRow key={task.id} task={task} onToggle={toggleTask} onDelete={deleteTask} />
      ))}
      {selectedDay ? null : (
        <AddMeetingInput onAdd={addTask} />
      )}

      <Text className="text-lg font-semibold mt-4 mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">Reminders</Text>
      {reminders.map((task) => (
        <TaskRow key={task.id} task={task} onToggle={toggleTask} onDelete={deleteTask} />
      ))}
      {selectedDay ? null : (
        <AddTaskInput
          list="reminder"
          onAdd={addTask}
          placeholder="Add a reminder..."
          existingTitles={titlesFor("reminder")}
        />
      )}
    </ScrollView>
  );
}
