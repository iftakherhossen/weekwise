import { Alert, Pressable, Text, View } from "react-native";
import type { Task } from "../types";

interface TaskRowProps {
  task: Task;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

export default function TaskRow({ task, onToggle, onDelete }: TaskRowProps) {
  const confirmDelete = () => {
    Alert.alert("Delete task?", `"${task.title}" will be removed.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => onDelete(task.id) },
    ]);
  };

  const when = [task.day, task.time].filter(Boolean).join(" • ");

  return (
    <Pressable
      onPress={() => onToggle(task.id)}
      className="flex-row items-center bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-2"
    >
      <View
        className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
          task.done
            ? "bg-[#0F3D2E] border-[#0F3D2E] dark:bg-[#8FAE7A] dark:border-[#8FAE7A]"
            : "border-[#8FAE7A]"
        }`}
      >
        {task.done ? <Text className="text-white dark:text-[#2B2D42] text-xs">✓</Text> : null}
      </View>
      <View className="flex-1">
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
      </View>
      <Pressable onPress={confirmDelete} className="ml-2 px-2 py-1">
        <Text className="text-lg text-[#8FAE7A]">✕</Text>
      </Pressable>
    </Pressable>
  );
}
