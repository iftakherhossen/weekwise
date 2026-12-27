import { memo } from "react";
import { Pressable, Text, View } from "react-native";
import { localeFor, useLanguage } from "../i18n/strings";
import type { Language } from "../storage/settings";
import type { Task } from "../types";
import { PopIcon } from "./AnimatedGlyph";

interface TaskRowProps {
  task: Task;
  groupName?: string;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
  // Past weeks are a record: shown but not ticked, edited or deleted.
  readOnly?: boolean;
}

// A deadline stored as YYYY-MM-DD, shown as a short local date.
const formatDeadline = (deadline: string, lang: Language): string => {
  const [y, m, d] = deadline.split("-").map((x) => parseInt(x, 10));
  if ([y, m, d].some((n) => Number.isNaN(n))) return deadline;
  return new Date(y, m - 1, d).toLocaleDateString(localeFor(lang), { day: "numeric", month: "short" });
};

// Memoized: a row only re-renders when its own task or props change, so
// ticking one task doesn't re-render every row in the list.
function TaskRow({ task, groupName, onToggle, onOpen, readOnly }: TaskRowProps) {
  const lang = useLanguage();

  const deadline = task.deadline ? formatDeadline(task.deadline, lang) : null;
  const when = [task.day, task.time, deadline].filter(Boolean).join(" • ");

  const circleClass = `w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
    task.done
      ? "bg-[#386641] border-[#386641] dark:bg-[#A8BFA5] dark:border-[#A8BFA5]"
      : "border-[#386641] dark:border-[#A8BFA5]"
  }`;

  const titleContent = (
    <>
      <Text
        className={`text-base ${
          task.done
            ? // Done: greyed out (muted grey in light mode, dimmed sage in
              // dark mode) plus the strikethrough — see the faded row below.
              "line-through text-gray-400 dark:text-[#7A8F78]"
            : "text-[#1B2A1D] dark:text-[#F2EDE3]"
        }`}
      >
        {task.title}
      </Text>
      {groupName ? (
        <Text className="text-xs text-gray-500 dark:text-[#A8BFA5]">{groupName}</Text>
      ) : null}
      {when ? (
        <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]">{when}</Text>
      ) : null}
    </>
  );

  return (
    <View className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#E8DFC8] dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-2">
      {readOnly ? (
        <View className={circleClass}>
          {task.done ? (
            <PopIcon name="check" popKey={task.done} size={12} color="#FFFFFF" darkColor="#0F1E12" />
          ) : null}
        </View>
      ) : (
        <Pressable onPress={() => onToggle(task.id)} className={circleClass}>
          {task.done ? (
            <PopIcon name="check" popKey={task.done} size={12} color="#FFFFFF" darkColor="#0F1E12" />
          ) : null}
        </Pressable>
      )}
      {readOnly ? (
        // Done: the text side of the row fades (opacity-60) so a done task
        // reads as muted at a glance. The checkbox above is NOT faded —
        // it stays full-strength so the tick is still obvious.
        <View className={`flex-1 ${task.done ? "opacity-60" : ""}`}>{titleContent}</View>
      ) : (
        <Pressable onPress={() => onOpen(task.id)} className={`flex-1 ${task.done ? "opacity-60" : ""}`}>
          {titleContent}
        </Pressable>
      )}
      {/* No delete button on the row: delete and edit live in the task
          detail modal (three-dot menu), so a task must be opened to
          change or delete it. */}
    </View>
  );
}

export default memo(TaskRow);
