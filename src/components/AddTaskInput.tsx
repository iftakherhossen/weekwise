import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import { t, useLanguage } from "../i18n/strings";
import { findSimilar } from "../utils/tasks";
import type { TaskList } from "../types";

interface AddTaskInputProps {
  list: TaskList;
  onAdd: (title: string, list: TaskList) => void;
  placeholder?: string;
  existingTitles: string[];
}

export default function AddTaskInput({
  list,
  onAdd,
  placeholder = "Add a task...",
  existingTitles,
}: AddTaskInputProps) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const { colorScheme } = useColorScheme();
  const lang = useLanguage();

  const similar = findSimilar(text, existingTitles);

  const submit = () => {
    const title = text.trim();
    if (!title) return;
    onAdd(title, list);
    setText("");
  };

  return (
    <View className="mb-4">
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
          placeholder={placeholder}
          placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
          className="flex-1 text-base py-2 text-[#2B2D42] dark:text-[#EDEDE9]"
        />
        <Pressable
          onPress={submit}
          className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-2 ml-2"
        >
          <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "add")}</Text>
        </Pressable>
      </View>
      {similar ? (
        <Text className="text-amber-600 text-sm mt-1 px-1">
          {t(lang, "dupWarning").replace("{name}", similar)}
        </Text>
      ) : null}
    </View>
  );
}
