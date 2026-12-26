import { Alert, Pressable, Text, View } from "react-native";
import { localeFor, useLanguage } from "../i18n/strings";
import type { Language } from "../storage/settings";
import type { Task } from "../types";

interface TaskRowProps {
  task: Task;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
}

// A deadline stored as YYYY-MM-DD, shown as a short local date.
const formatDeadline = (deadline: string, lang: Language): string => {
  const [y, m, d] = deadline.split("-").map((x) => parseInt(x, 10));
  if ([y, m, d].some((n) => Number.isNaN(n))) return deadline;
  return new Date(y, m - 1, d).toLocaleDateString(localeFor(lang), { day: "numeric", month: "short" });
};

export default function TaskRow({ task, onToggle, onDelete, onOpen }: TaskRowProps) {
  const lang = useLanguage();

  const confirmDelete = () => {
    Alert.alert("Delete task?", `"${task.title}" will be removed.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => onDelete(task.id) },
    ]);
  };

  const deadline = task.deadline ? formatDeadline(task.deadline, lang) : null;
  const when = [task.day, task.time, deadline].filter(Boolean).join(" • ");

  return (
    <View className="flex-row items-center bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-2">
      <Pressable
        onPress={() => onToggle(task.id)}
        className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
          task.done
            ? "bg-[#0F3D2E] border-[#0F3D2E] dark:bg-[#8FAE7A] dark:border-[#8FAE7A]"
            : "border-[#8FAE7A]"
        }`}
      >
        {task.done ? <Text className="text-white dark:text-[#2B2D42] text-xs">✓</Text> : null}
      </Pressable>
      <Pressable onPress={() => onOpen(task.id)} className="flex-1">
        <Text
          className={`text-base ${
            task.done
              ? "line-through text-[#8FAE7A]"
              : "text-[#2B2D42] dark:text-[#EDEDE9]"
          }`}
        >
          {task.title}
        </Text>
        {when ? (
          <Text className="text-sm text-gray-500 dark:text-[#8FAE7A]">{when}</Text>
        ) : null}
      </Pressable>
      <Pressable onPress={confirmDelete} className="ml-2 px-2 py-1">
        <Text className="text-lg text-[#8FAE7A]">✕</Text>
      </Pressable>
    </View>
  );
}
