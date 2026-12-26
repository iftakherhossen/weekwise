import { Pressable, Text, View } from "react-native";
import { dayShort, useLanguage } from "../i18n/strings";
import type { Task } from "../types";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface BarChartProps {
  tasks: Task[];
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
}

export default function BarChart({ tasks, selectedDay, onSelectDay }: BarChartProps) {
  const lang = useLanguage();
  const counts = days.map(
    (day) => tasks.filter((t) => t.done && t.completedDay === day).length
  );
  const max = Math.max(...counts, 1);

  return (
    <View className="flex-row items-end justify-between bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 pt-4 pb-3">
      {days.map((day, i) => {
        const count = counts[i];
        const height = (count / max) * 72;
        return (
          <Pressable
            key={day}
            onPress={() => onSelectDay(selectedDay === day ? null : day)}
            className="items-center flex-1"
          >
            <Text className="text-xs text-gray-500 dark:text-[#8FAE7A] mb-1">{count}</Text>
            <View
              style={{ height: Math.max(height, 6) }}
              className={`w-6 rounded-t-lg ${
                selectedDay === day
                  ? "bg-[#0F3D2E] dark:bg-[#8FAE7A]"
                  : "bg-[#8FAE7A] dark:bg-[#3A5A40]"
              }`}
            />
            <Text className="text-xs text-gray-500 dark:text-[#8FAE7A] mt-1">{dayShort(day, lang)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
