import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import { dayShort, t, useLanguage } from "../i18n/strings";
import type { TaskList } from "../types";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface AddMeetingInputProps {
  onAdd: (title: string, list: TaskList, day?: string, time?: string) => void;
  list?: TaskList;
  placeholder?: string;
}

export default function AddMeetingInput({
  onAdd,
  list = "meeting",
  placeholder = "Add a meeting...",
}: AddMeetingInputProps) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [time, setTime] = useState("");
  const [timeFocused, setTimeFocused] = useState(false);
  const [dayMenuOpen, setDayMenuOpen] = useState(false);
  const [day, setDay] = useState(() => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return days[new Date().getDay()];
  });
  const { colorScheme } = useColorScheme();
  const lang = useLanguage();

  const submit = () => {
    const title = text.trim();
    if (!title) return;
    onAdd(title, list, day, time.trim() || undefined);
    setText("");
    setTime("");
  };

  return (
    <View className="mb-4 z-10">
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
      <View className="flex-row gap-2 mt-2">
        <View className="flex-1 relative">
          <Pressable
            onPress={() => setDayMenuOpen((o) => !o)}
            className="flex-row items-center bg-white dark:bg-[#0F3D2E] border border-[#8FAE7A] dark:border-[#3A5A40] rounded-2xl px-4 h-12"
          >
            <Text className="flex-1 text-base text-[#2B2D42] dark:text-[#EDEDE9]">{dayShort(day, lang)}</Text>
            <Text className="text-[#0F3D2E] dark:text-[#8FAE7A] text-base">{dayMenuOpen ? "▲" : "▼"}</Text>
          </Pressable>
          {dayMenuOpen ? (
            <View className="absolute top-full left-0 right-0 z-50 shadow-lg bg-white dark:bg-[#0F3D2E] border border-[#8FAE7A] dark:border-[#3A5A40] rounded-2xl mt-2 overflow-hidden">
              {DAYS.map((d, i) => (
                <Pressable
                  key={d}
                  onPress={() => {
                    setDay(d);
                    setDayMenuOpen(false);
                  }}
                  className={`flex-row items-center px-4 py-3 ${
                    i < DAYS.length - 1 ? "border-b border-gray-100 dark:border-[#3A5A40]" : ""
                  }`}
                >
                  <Text
                    className={`text-base ${
                      d === day
                        ? "text-[#0F3D2E] dark:text-[#8FAE7A] font-semibold"
                        : "text-[#2B2D42] dark:text-[#EDEDE9]"
                    }`}
                  >
                    {dayShort(d, lang)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
        <TextInput
          value={time}
          onChangeText={setTime}
          onFocus={() => setTimeFocused(true)}
          onBlur={() => setTimeFocused(false)}
          placeholder="10:00"
          placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
          keyboardType="numbers-and-punctuation"
          className={`flex-1 bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 h-12 text-base border text-[#2B2D42] dark:text-[#EDEDE9] ${
            timeFocused ? "border-[#0F3D2E] dark:border-[#8FAE7A]" : "border-[#8FAE7A] dark:border-[#3A5A40]"
          }`}
        />
      </View>
    </View>
  );
}
