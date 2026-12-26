import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import { t, useLanguage } from "../../i18n/strings";
import { loadTasks, saveTasks } from "../../storage/tasks";
import type { Task } from "../../types";

const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const lang = useLanguage();
  const { colorScheme } = useColorScheme();
  const [task, setTask] = useState<Task | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      const all = (await loadTasks()) ?? [];
      const found = all.find((x) => x.id === id) ?? null;
      setTask(found);
      if (found) {
        setTitle(found.title);
        setDeadline(found.deadline ?? "");
        setNote(found.note ?? "");
        setDone(found.done);
      }
      setLoaded(true);
    })();
  }, [id]);

  const save = async () => {
    if (!task) return;
    const all = (await loadTasks()) ?? [];
    await saveTasks(
      all.map((x) =>
        x.id === task.id
          ? {
              ...x,
              title: title.trim() || x.title,
              deadline: deadline.trim() || undefined,
              note: note.trim() || undefined,
              done,
            }
          : x
      )
    );
    router.back();
  };

  const remove = () => {
    if (!task) return;
    Alert.alert(t(lang, "delete"), `"${task.title}"`, [
      { text: t(lang, "cancel"), style: "cancel" },
      {
        text: t(lang, "delete"),
        style: "destructive",
        onPress: async () => {
          const all = (await loadTasks()) ?? [];
          await saveTasks(all.filter((x) => x.id !== task.id));
          router.back();
        },
      },
    ]);
  };

  const chip = (selected: boolean, label: string, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={onPress}
      className={`rounded-full px-4 py-2 border ${
        selected
          ? "bg-[#0F3D2E] dark:bg-[#8FAE7A] border-[#0F3D2E] dark:border-[#8FAE7A]"
          : "bg-white dark:bg-[#0F3D2E] border-[#8FAE7A] dark:border-[#3A5A40]"
      }`}
    >
      <Text className={`font-semibold ${selected ? "text-white dark:text-[#2B2D42]" : "text-[#2B2D42] dark:text-[#EDEDE9]"}`}>
        {label}
      </Text>
    </Pressable>
  );

  const today = toISODate(new Date());
  const tomorrow = toISODate(new Date(Date.now() + 24 * 60 * 60 * 1000));

  if (!loaded) return null;

  if (!task) {
    return (
      <ScrollView className="flex-1 bg-[#EDEDE9] dark:bg-[#2B2D42] px-4 pt-12" contentContainerStyle={{ paddingBottom: 100 }}>
        <Pressable onPress={() => router.back()} className="self-start mb-4">
          <Text className="text-base text-[#0F3D2E] dark:text-[#8FAE7A]">← {t(lang, "back")}</Text>
        </Pressable>
        <Text className="text-lg text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "taskNotFound")}</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView className="flex-1 bg-[#EDEDE9] dark:bg-[#2B2D42] px-4 pt-12" contentContainerStyle={{ paddingBottom: 100 }}>
      <Pressable onPress={() => router.back()} className="self-start mb-4">
        <Text className="text-base text-[#0F3D2E] dark:text-[#8FAE7A]">← {t(lang, "back")}</Text>
      </Pressable>
      <Text className="text-2xl font-bold text-[#2B2D42] dark:text-[#EDEDE9] mb-4">{t(lang, "taskDetails")}</Text>

      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
        className="bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 py-3 mb-4 text-lg border border-[#8FAE7A] dark:border-[#3A5A40] text-[#2B2D42] dark:text-[#EDEDE9]"
      />

      <View className="flex-row items-center justify-between py-2 mb-4">
        <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "doneThisWeek")}</Text>
        <Switch
          value={done}
          onValueChange={setDone}
          trackColor={{ false: "#8FAE7A", true: "#0F3D2E" }}
          thumbColor="#EDEDE9"
          ios_backgroundColor="#8FAE7A"
        />
      </View>

      <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mb-2">{t(lang, "deadline")}</Text>
      <TextInput
        value={deadline}
        onChangeText={setDeadline}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
        className="bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 h-12 mb-2 text-base border border-[#8FAE7A] dark:border-[#3A5A40] text-[#2B2D42] dark:text-[#EDEDE9]"
      />
      <View className="flex-row gap-2 mb-4">
        {chip(deadline === today, t(lang, "today"), () => setDeadline(today))}
        {chip(deadline === tomorrow, t(lang, "tomorrow"), () => setDeadline(tomorrow))}
        {chip(deadline === "", t(lang, "noDeadline"), () => setDeadline(""))}
      </View>

      <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mb-2">{t(lang, "note")}</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        multiline
        numberOfLines={4}
        textAlignVertical="top"
        placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
        className="bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 py-3 mb-4 text-base border border-[#8FAE7A] dark:border-[#3A5A40] text-[#2B2D42] dark:text-[#EDEDE9]"
        style={{ minHeight: 100 }}
      />

      <Pressable onPress={save} className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-3 items-center mb-2">
        <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "save")}</Text>
      </Pressable>
      <Pressable onPress={remove} className="rounded-full px-4 py-3 items-center border border-red-500">
        <Text className="text-red-600 font-semibold">{t(lang, "delete")}</Text>
      </Pressable>
    </ScrollView>
  );
}
