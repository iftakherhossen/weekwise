import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import type { TaskList } from "../types";
import { findSimilar } from "../utils/tasks";

const LIST_OPTIONS: { value: TaskList; label: string }[] = [
  { value: "todo", label: "To-do" },
  { value: "priority", label: "Priority" },
  { value: "reminder", label: "Reminder" },
  { value: "meeting", label: "Meeting" },
];

interface QuickAddTaskProps {
  onAdd: (title: string, list: TaskList) => void;
  existingTitles: string[];
}

export default function QuickAddTask({ onAdd, existingTitles }: QuickAddTaskProps) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<TaskList[]>(["todo"]);
  const { colorScheme } = useColorScheme();

  const similar = findSimilar(text, existingTitles);

  const toggleList = (list: TaskList) => {
    setSelected((prev) => {
      if (prev.includes(list)) {
        // Keep at least one list selected.
        if (prev.length === 1) return prev;
        return prev.filter((l) => l !== list);
      }
      return [...prev, list];
    });
  };

  const submit = () => {
    const title = text.trim();
    if (!title || selected.length === 0) return;
    selected.forEach((list) => onAdd(title, list));
    setText("");
  };

  const selectedLabels = LIST_OPTIONS.filter((o) => selected.includes(o.value))
    .map((o) => o.label)
    .join(", ");

  return (
    <View className="mb-4 md:flex-row md:items-start md:gap-3 z-10">
      <View className="md:flex-[7]">
        <View
          className={`flex-row items-center bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 h-12 border ${
            focused
              ? "border-[#0F3D2E] dark:border-[#8FAE7A]"
              : "border-[#8FAE7A] dark:border-[#3A5A40]"
          }`}
        >
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Add a task..."
            placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
            className="flex-1 text-base py-2 text-[#2B2D42] dark:text-[#EDEDE9]"
          />
          <Pressable
            onPress={submit}
            className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-2 ml-2"
          >
            <Text className="text-white dark:text-[#2B2D42] font-semibold">Add</Text>
          </Pressable>
        </View>
        {similar ? (
          <Text className="text-amber-600 text-sm mt-1 px-1">
            You already have "{similar}" — add it anyway?
          </Text>
        ) : null}
      </View>
      <View className="md:flex-[3]">
        <Pressable
          onPress={() => setMenuOpen((o) => !o)}
          className="flex-row items-center mt-2 md:mt-0 bg-white dark:bg-[#0F3D2E] border border-[#8FAE7A] dark:border-[#3A5A40] rounded-2xl px-4 h-12"
        >
          <Text className="flex-1 text-base text-[#2B2D42] dark:text-[#EDEDE9]">Lists: {selectedLabels}</Text>
          <Text className="text-[#0F3D2E] dark:text-[#8FAE7A] text-base">{menuOpen ? "▲" : "▼"}</Text>
        </Pressable>
        {menuOpen ? (
          <View className="absolute top-full left-0 right-0 z-50 shadow-lg bg-white dark:bg-[#0F3D2E] border border-[#8FAE7A] dark:border-[#3A5A40] rounded-2xl mt-2 overflow-hidden">
            {LIST_OPTIONS.map((option, i) => {
              const isSelected = selected.includes(option.value);
              return (
                <Pressable
                  key={option.value}
                  onPress={() => toggleList(option.value)}
                  className={`flex-row items-center px-4 py-3 ${
                    i < LIST_OPTIONS.length - 1 ? "border-b border-gray-100 dark:border-[#3A5A40]" : ""
                  }`}
                >
                  <View
                    className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
                      isSelected
                        ? "bg-[#0F3D2E] border-[#0F3D2E] dark:bg-[#8FAE7A] dark:border-[#8FAE7A]"
                        : "border-[#8FAE7A]"
                    }`}
                  >
                    {isSelected ? <Text className="text-white dark:text-[#2B2D42] text-xs">✓</Text> : null}
                  </View>
                  <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}
