import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import { dayShort, t, useLanguage } from "../i18n/strings";
import type { StartDay } from "../storage/settings";
import { isoWeekNumber, shiftWeekISO, weekStartISO } from "../storage/weekHistory";
import type { TaskList } from "../types";
import { findSimilar } from "../utils/tasks";
import BottomSheetModal from "./BottomSheetModal";
import PrioritySlider from "./PrioritySlider";
import { AnimatedChevron, PopIcon } from "./AnimatedGlyph";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface QuickAddTaskProps {
  onAdd: (
    title: string,
    list: TaskList,
    day?: string,
    time?: string,
    priority?: number,
    remindTime?: string,
    week?: string,
    note?: string
  ) => void;
  existingTitles: string[];
  lists: { id: string; name: string; kind: "week" | "dated" }[];
  // The week's first day, so the week options follow the user's setting.
  startDay: StartDay;
  // The week the picker defaults to (the week being viewed on the Week
  // tab); the current week when not given.
  defaultWeek?: string;
  // True while the Add sheet is open — the picker resets to the default
  // week each time it opens, and the sheet itself is shown.
  visible: boolean;
  // Closes the sheet (swipe down, tap outside, drag handle).
  onClose: () => void;
}

export default function QuickAddTask({ onAdd, existingTitles, lists, startDay, defaultWeek, visible, onClose }: QuickAddTaskProps) {
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [focused, setFocused] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<TaskList>(() =>
    lists.some((l) => l.id === "todo") ? "todo" : (lists[0]?.id ?? "todo")
  );
  const [day, setDay] = useState(() => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return days[new Date().getDay()];
  });
  const [dayMenuOpen, setDayMenuOpen] = useState(false);
  const [time, setTime] = useState("");
  const [timeFocused, setTimeFocused] = useState(false);
  const [priority, setPriority] = useState(3);
  const [remindTime, setRemindTime] = useState("");
  const [remindFocused, setRemindFocused] = useState(false);
  const { colorScheme } = useColorScheme();
  const lang = useLanguage();

  // Week picker: the current week plus the next 4. No previous week can
  // be picked. The current week is labelled "(this week)".
  const currentWeekStart = weekStartISO(new Date(), startDay);
  const weekOptions = [0, 1, 2, 3, 4].map((i) => shiftWeekISO(currentWeekStart, i));
  const [selectedWeek, setSelectedWeek] = useState(defaultWeek ?? currentWeekStart);
  const [weekMenuOpen, setWeekMenuOpen] = useState(false);
  // Reset the picker to the default week each time the sheet opens.
  useEffect(() => {
    if (visible) setSelectedWeek(defaultWeek ?? currentWeekStart);
  }, [visible, defaultWeek, currentWeekStart]);

  const weekLabel = (iso: string) => {
    const base = t(lang, "weekNumber").replace("{n}", String(isoWeekNumber(iso)));
    return iso === currentWeekStart ? `${base} ${t(lang, "thisWeekTag")}` : base;
  };

  const similar = findSimilar(text, existingTitles);
  const selectedList = lists.find((l) => l.id === selected) ?? lists[0];
  const effectiveSelected = selectedList?.id ?? "todo";
  const isDated = selectedList?.kind === "dated";
  const isPriority = effectiveSelected === "priority";
  const isReminder = effectiveSelected === "reminder";

  // The title is required: whitespace-only does not count. The Add
  // button is faded and disabled until there is a real title.
  const canSubmit = text.trim().length > 0;

  const submit = () => {
    const title = text.trim();
    if (!title) return;
    onAdd(
      title,
      effectiveSelected,
      isDated ? day : undefined,
      isDated ? time.trim() || undefined : undefined,
      isPriority ? priority : undefined,
      isReminder ? remindTime.trim() || undefined : undefined,
      selectedWeek,
      note.trim() || undefined
    );
    setText("");
    setNote("");
    setTime("");
    setRemindTime("");
  };

  const inputBorder = (isFocused: boolean) =>
    isFocused
      ? "border-[#386641] dark:border-[#A8BFA5]"
      : "border-[#A7C957] dark:border-[#2A4A2C]";

  // QuickAddTask owns its sheet now, so the Add button can sit in the
  // sheet footer (pinned to the bottom) instead of at the end of the
  // scrolling fields. Same pattern as the task detail modal's Done /
  // To do button. On iOS the sheet is taller than the fields, so a
  // button at the end of the scrolling content floated in the middle
  // with empty space below it; the footer stays fixed at the bottom.
  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      hasDropdown
      footer={
        <Pressable
          onPress={submit}
          disabled={!canSubmit}
          className={`bg-[#386641] dark:bg-[#A8BFA5] rounded-2xl h-12 items-center justify-center ${canSubmit ? "" : "opacity-40"}`}
        >
          <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold text-base">{t(lang, "add")}</Text>
        </Pressable>
      }
    >
    <View className="mb-4 z-10">
      <Text className="text-xl font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] px-1">{t(lang, "addTaskTitle")}</Text>
      <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] px-1 mb-2">{t(lang, "addTaskSubtitle")}</Text>
      <View className="relative mb-2">
        <Pressable
          onPress={() => setWeekMenuOpen((o) => !o)}
          className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
        >
          <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">
            {t(lang, "week")}: {weekLabel(selectedWeek)}
          </Text>
          <AnimatedChevron open={weekMenuOpen} size={16} color="#386641" darkColor="#A8BFA5" />
        </Pressable>
        {weekMenuOpen ? (
          <ScrollView
            className="absolute top-full left-0 right-0 z-50 shadow-lg bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl mt-2 overflow-hidden"
            style={{ maxHeight: 240 }}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            {weekOptions.map((option, i) => {
              const isSelected = option === selectedWeek;
              return (
                <Pressable
                  key={option}
                  onPress={() => {
                    setSelectedWeek(option);
                    setWeekMenuOpen(false);
                  }}
                  className={`flex-row items-center px-4 py-3 ${
                    i < weekOptions.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
                  }`}
                >
                  <View
                    className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
                      isSelected
                        ? "bg-[#386641] border-[#386641] dark:bg-[#A8BFA5] dark:border-[#A8BFA5]"
                        : "border-[#A7C957]"
                    }`}
                  >
                    {isSelected ? (
                      <PopIcon name="check" popKey={isSelected} size={12} color="#FFFFFF" darkColor="#0F1E12" />
                    ) : null}
                  </View>
                  <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{weekLabel(option)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      <View className="relative mb-2">
        <Pressable
          onPress={() => setMenuOpen((o) => !o)}
          className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
        >
          <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">
            {t(lang, "taskType")}: {selectedList?.name ?? ""}
          </Text>
          <AnimatedChevron open={menuOpen} size={16} color="#386641" darkColor="#A8BFA5" />
        </Pressable>
        {menuOpen ? (
          <ScrollView
            className="absolute top-full left-0 right-0 z-50 shadow-lg bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl mt-2 overflow-hidden"
            style={{ maxHeight: 240 }}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            {lists.map((option, i) => {
              const isSelected = option.id === effectiveSelected;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => {
                    setSelected(option.id);
                    setMenuOpen(false);
                  }}
                  className={`flex-row items-center px-4 py-3 ${
                    i < lists.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
                  }`}
                >
                  <View
                    className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
                      isSelected
                        ? "bg-[#386641] border-[#386641] dark:bg-[#A8BFA5] dark:border-[#A8BFA5]"
                        : "border-[#A7C957]"
                    }`}
                  >
                    {isSelected ? (
                      <PopIcon name="check" popKey={isSelected} size={12} color="#FFFFFF" darkColor="#0F1E12" />
                    ) : null}
                  </View>
                  <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{option.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* Title input: a normal single-line input, same height as the
          picker rows (h-12), text vertically centred. No explicit
          lineHeight — on iOS it pushed the text off-centre. */}
      <View
        className={`flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 border ${inputBorder(focused)}`}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={t(lang, "quickAddPlaceholder")}
          placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
          textAlignVertical="center"
          className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]"
        />
      </View>
      {similar ? (
        <Text className="text-amber-600 dark:text-amber-400 text-sm mt-1 px-1">
          {t(lang, "dupWarning").replace("{name}", similar)}
        </Text>
      ) : null}

      {/* Notes: an optional multi-line textarea — the task saves it as its
          note. The Add button only depends on the title, never on this
          field. Taller (about 3 lines) with an explicit lineHeight, so
          descenders (y, g, p, j) in Nunito are fully visible. */}
      <View className="mt-2">
        <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-1 px-1">
          {t(lang, "notes")} ({t(lang, "optional")})
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
          placeholder={t(lang, "notesPlaceholder")}
          placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          className={`bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 py-3 text-base border text-[#1B2A1D] dark:text-[#F2EDE3] ${inputBorder(noteFocused)}`}
          style={{ minHeight: 110, lineHeight: 24 }}
        />
      </View>

      {isDated ? (
        <View className="flex-row gap-2 mt-2">
          <View className="flex-1 relative">
            <Pressable
              onPress={() => setDayMenuOpen((o) => !o)}
              className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
            >
              <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{dayShort(day, lang)}</Text>
              <AnimatedChevron open={dayMenuOpen} size={16} color="#386641" darkColor="#A8BFA5" />
            </Pressable>
            {dayMenuOpen ? (
              <ScrollView
                className="absolute top-full left-0 right-0 z-50 shadow-lg bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl mt-2 overflow-hidden"
                style={{ maxHeight: 240 }}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
              >
                {DAYS.map((d, i) => (
                  <Pressable
                    key={d}
                    onPress={() => {
                      setDay(d);
                      setDayMenuOpen(false);
                    }}
                    className={`flex-row items-center px-4 py-3 ${
                      i < DAYS.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
                    }`}
                  >
                    <Text
                      className={`text-base ${
                        d === day
                          ? "text-[#386641] dark:text-[#A8BFA5] font-nunito-semibold"
                          : "text-[#1B2A1D] dark:text-[#F2EDE3]"
                      }`}
                    >
                      {dayShort(d, lang)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </View>
          <TextInput
            value={time}
            onChangeText={setTime}
            onFocus={() => setTimeFocused(true)}
            onBlur={() => setTimeFocused(false)}
            placeholder="10:00"
            placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
            keyboardType="numbers-and-punctuation"
            className={`flex-1 bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border text-[#1B2A1D] dark:text-[#F2EDE3] ${inputBorder(timeFocused)}`}
          />
        </View>
      ) : null}

      {isPriority ? <PrioritySlider value={priority} onChange={setPriority} /> : null}

      {isReminder ? (
        <View className="mt-2">
          <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-1 px-1">{t(lang, "remindTime")}</Text>
          <TextInput
            value={remindTime}
            onChangeText={setRemindTime}
            onFocus={() => setRemindFocused(true)}
            onBlur={() => setRemindFocused(false)}
            placeholder="10:00"
            placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
            keyboardType="numbers-and-punctuation"
            className={`bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border text-[#1B2A1D] dark:text-[#F2EDE3] ${inputBorder(remindFocused)}`}
          />
        </View>
      ) : null}

    </View>
    </BottomSheetModal>
  );
}
