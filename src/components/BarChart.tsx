import { Pressable, Text, View } from "react-native";
import { dayShort, useLanguage } from "../i18n/strings";
import type { WeekendOption } from "../storage/settings";
import type { Task } from "../types";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Which day labels count as weekend, from the user's Weekend setting.
// A custom weekend uses the chosen days (JS getDay() numbers, 0 = Sunday).
function weekendDays(weekend: WeekendOption, customDays?: number[]): string[] {
  if (weekend === "custom") {
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const days = (customDays ?? [6, 0]).map((n) => names[n]).filter(Boolean);
    return days.length > 0 ? days : ["Sat", "Sun"];
  }
  if (weekend === "fri-sat") return ["Fri", "Sat"];
  if (weekend === "fri") return ["Fri"];
  return ["Sat", "Sun"];
}

interface BarChartProps {
  tasks: Task[];
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
  weekend: WeekendOption;
  weekendCustomDays?: number[];
}

export default function BarChart({ tasks, selectedDay, onSelectDay, weekend, weekendCustomDays }: BarChartProps) {
  const lang = useLanguage();
  const weekendSet = new Set(weekendDays(weekend, weekendCustomDays));
  const counts = days.map(
    (day) => tasks.filter((t) => t.done && t.completedDay === day).length
  );
  const max = Math.max(...counts, 1);

  return (
    <View className="flex-row items-end justify-between bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 pt-4 pb-3">
      {days.map((day, i) => {
        const count = counts[i];
        const height = (count / max) * 72;
        return (
          <Pressable
            key={day}
            onPress={() => onSelectDay(selectedDay === day ? null : day)}
            className="items-center flex-1"
          >
            <Text className="text-xs text-gray-500 dark:text-[#A8BFA5] mb-1">{count}</Text>
            <View
              style={{ height: Math.max(height, 6) }}
              className={`w-6 rounded-t-lg ${
                selectedDay === day
                  ? "bg-[#386641] dark:bg-[#A8BFA5]"
                  : "bg-[#A7C957] dark:bg-[#2A4A2C]"
              }`}
            />
            <Text
              className={`text-xs mt-1 ${
                weekendSet.has(day)
                  ? "text-[#386641] dark:text-[#F2EDE3] font-nunito-semibold"
                  : "text-gray-500 dark:text-[#A8BFA5]"
              }`}
            >
              {dayShort(day, lang)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
