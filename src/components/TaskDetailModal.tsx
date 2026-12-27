import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import BottomSheetModal from "./BottomSheetModal";
import { AnimatedChevron, PopIcon, PressIcon } from "./AnimatedGlyph";
import PrioritySlider from "./PrioritySlider";
import { dayShort, localeFor, t, useLanguage } from "../i18n/strings";
import type { Language, StartDay } from "../storage/settings";
import { addDaysISO, isoWeekNumber, shiftWeekISO, weekStartISO } from "../storage/weekHistory";
import type { Task } from "../types";

interface TaskDetailModalProps {
  task: Task | null;
  listName?: string;
  // The lists the task can be moved to (same shape as the add form's
  // Type picker), and the week start day for the week picker.
  lists: { id: string; name: string; kind: "week" | "dated" }[];
  startDay: StartDay;
  onClose: () => void;
  onToggleDone: (id: string) => void;
  onSave: (task: Task) => void;
  onDelete: (id: string) => void;
}

// A deadline stored as YYYY-MM-DD, shown as a short local date.
// Same formatting as the task row, so the modal and the list agree.
const formatDeadline = (deadline: string, lang: Language): string => {
  const [y, m, d] = deadline.split("-").map((x) => parseInt(x, 10));
  if ([y, m, d].some((n) => Number.isNaN(n))) return deadline;
  return new Date(y, m - 1, d).toLocaleDateString(localeFor(lang), { day: "numeric", month: "short" });
};

// An ISO timestamp (createdAt or updatedAt), shown as a short local
// date plus time (e.g. "21 Dec 2026, 10:00"). Returns null when it
// cannot be parsed, so the row falls back to "Not set" instead of
// ever crashing.
const formatTimestamp = (value: string | undefined, lang: Language): string | null => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(localeFor(lang), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Weekday short codes, same order as the add form's day picker.
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// The task detail as a bottom-sheet modal over the Week home page,
// instead of a separate page (the old task/[id] screen). Two modes:
//
// - View: the task's fields laid out read-only (list, priority,
//   deadline, remind-at, note, created, updated, plus a "Meeting at"
//   field with the full date + time for dated tasks with a day/time).
//   and a three-dot (⋮) menu in the top-right holding exactly Edit and
//   Delete. The menu sits on the lightest palette colour (cream
//   #F2E8CF in light mode, light sage #A8BFA5 in dark mode) and closes
//   on any tap outside it, as well as from the ⋮ button or by picking
//   an option. Edit and Delete live ONLY behind that menu — there are no
//   Edit/Delete buttons on the modal itself. There is no checkbox in the
//   header: the Done/To do button in the footer is the only way to tick
//   the task done/undone.
// - Edit: the same edit form as the old detail page (title, list and
//   week pickers, deadline + Today/Tomorrow/No deadline chips, note,
//   Save), plus the list-specific fields of the picked Type, same as
//   the add form: the priority slider for Priorities, day + time for a
//   dated list (Meetings or a custom dated list), and the remind-at
//   time for Reminders. They follow the task's current values when
//   edit opens and swap live when the Type picker changes; saving
//   writes only the fields of the selected type, so switching away
//   never clears the old values. There is no done switch here: the
//   Done/To do button in the view-mode footer is the only way to tick
//   the task, so saving an edit never changes its done state. Reached
//   only from the ⋮ menu; "← Back" returns to the view without saving.
//
// The done/undone button sits in the sheet footer, so it stays fixed
// at the bottom of the modal while the fields above it scroll. Its
// label always says what tapping it will do: "Done" for an undone
// task, "To do" for a task that is already done.
// The modal stays open after tapping it, so the user can see the row
// change; the list behind it updates too (same toggle as the list).
export default function TaskDetailModal({ task, listName, lists, startDay, onClose, onToggleDone, onSave, onDelete }: TaskDetailModalProps) {
  const lang = useLanguage();
  const { colorScheme } = useColorScheme();
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [menuOpen, setMenuOpen] = useState(false);
  // Edit-form state, filled in when Edit is chosen from the menu.
  const [editTitle, setEditTitle] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editNote, setEditNote] = useState("");
  // The list and week the task will belong to after saving — filled in
  // when Edit is chosen, so the pickers show the task's current values.
  const [editList, setEditList] = useState("");
  const [editWeek, setEditWeek] = useState("");
  const [listMenuOpen, setListMenuOpen] = useState(false);
  const [weekMenuOpen, setWeekMenuOpen] = useState(false);
  // List-specific values, filled in when Edit is chosen (see openEdit).
  // They keep the task's current values even when the Type picker
  // switches to another list, so switching away never clears them —
  // saving only writes the fields of the selected type.
  const [editPriority, setEditPriority] = useState(3);
  const [editDay, setEditDay] = useState("Mon");
  const [editTime, setEditTime] = useState("");
  const [editRemindTime, setEditRemindTime] = useState("");
  const [dayMenuOpen, setDayMenuOpen] = useState(false);

  // A newly opened task always starts in view mode with the menu closed.
  useEffect(() => {
    if (task) {
      setMode("view");
      setMenuOpen(false);
    }
  }, [task?.id]);

  if (!task) {
    return (
      <BottomSheetModal visible={false} onClose={onClose}>
        {null}
      </BottomSheetModal>
    );
  }

  const today = toISODate(new Date());
  const tomorrow = toISODate(new Date(Date.now() + 24 * 60 * 60 * 1000));

  // Week picker options (the add form's pattern): the task's own week
  // plus the current week and the next four. The task's week is always
  // in the list, so it shows as the selected value when edit mode opens.
  const currentWeekStart = weekStartISO(new Date(), startDay);
  const taskWeekStart = task.week ?? currentWeekStart;
  // Meeting date: week start + day offset, so the real calendar date shows.
  const meetingWhen = (): string => {
    const plain = [task.day, task.time].filter(Boolean).join(" • ");
    if (!task.day) return plain;
    const dayIndex = DAYS.indexOf(task.day);
    if (dayIndex < 0) return plain;
    const [y, m, d] = taskWeekStart.split("-").map((x) => parseInt(x, 10));
    if ([y, m, d].some((n) => Number.isNaN(n))) return plain;
    const dayGetDay = (dayIndex + 1) % 7;
    const startGetDay = startDay === "sun" ? 0 : startDay === "sat" ? 6 : 1;
    const offset = (dayGetDay - startGetDay + 7) % 7;
    const date = new Date(addDaysISO(taskWeekStart, offset) + "T00:00:00");
    if (Number.isNaN(date.getTime())) return plain;
    const dateText = date.toLocaleDateString(localeFor(lang), {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return task.time ? `${dateText} • ${task.time}` : dateText;
  };
  const when = meetingWhen();
  const editWeekOptions = Array.from(
    new Set([taskWeekStart, ...[0, 1, 2, 3, 4].map((i) => shiftWeekISO(currentWeekStart, i))])
  ).sort();
  const weekLabel = (iso: string) => {
    const base = t(lang, "weekNumber").replace("{n}", String(isoWeekNumber(iso)));
    return iso === currentWeekStart ? `${base} ${t(lang, "thisWeekTag")}` : base;
  };
  // Name of the list the edit picker currently has selected (the task's
  // list name as a fallback if it is not in the lists passed in).
  const editListName = lists.find((l) => l.id === editList)?.name ?? listName ?? editList;

  // Which list-specific fields the edit form shows — the exact rule the
  // add form uses, keyed on the Type picker (not the task's old list),
  // so switching Type swaps the fields live. A custom list follows its
  // kind: "dated" shows day/time, "week" shows the standard fields.
  const editSelectedList = lists.find((l) => l.id === editList);
  const isEditDated = editSelectedList?.kind === "dated";
  const isEditPriority = editList === "priority";
  const isEditReminder = editList === "reminder";

  // Done tasks read as done here too: greyed title + strikethrough,
  // same as the faded row in the list.
  const titleClass = task.done
    ? "line-through text-gray-400 dark:text-[#7A8F78] opacity-60"
    : "text-[#1B2A1D] dark:text-[#F2EDE3]";

  const openEdit = () => {
    setEditTitle(task.title);
    setEditDeadline(task.deadline ?? "");
    setEditNote(task.note ?? "");
    setEditList(task.list);
    setEditWeek(task.week ?? currentWeekStart);
    // List-specific fields start from the task's current values (the
    // priority defaults to 3 and the day to today, as in the add form,
    // when the task has none yet).
    setEditPriority(task.priority ?? 3);
    setEditDay(task.day ?? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date().getDay()]);
    setEditTime(task.time ?? "");
    setEditRemindTime(task.remindTime ?? "");
    setListMenuOpen(false);
    setWeekMenuOpen(false);
    setDayMenuOpen(false);
    setMenuOpen(false);
    setMode("edit");
  };

  const askDelete = () => {
    setMenuOpen(false);
    Alert.alert(
      t(lang, "deleteTaskTitle"),
      t(lang, "deleteTaskBody").replace("{title}", task.title),
      [
        { text: t(lang, "cancel"), style: "cancel" },
        { text: t(lang, "delete"), style: "destructive", onPress: () => onDelete(task.id) },
      ]
    );
  };

  // Edit form differs from the saved task? Used before leaving edit mode.
  const isEditDirty = (): boolean => {
    const defaultDay = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date().getDay()];
    return (
      editTitle !== task.title ||
      editDeadline !== (task.deadline ?? "") ||
      editNote !== (task.note ?? "") ||
      editList !== task.list ||
      editWeek !== (task.week ?? currentWeekStart) ||
      editPriority !== (task.priority ?? 3) ||
      editDay !== (task.day ?? defaultDay) ||
      editTime !== (task.time ?? "") ||
      editRemindTime !== (task.remindTime ?? "")
    );
  };

  // Leaving edit mode with unsaved changes asks first.
  const askDiscardChanges = (onDiscard: () => void) => {
    if (!isEditDirty()) {
      onDiscard();
      return;
    }
    Alert.alert(t(lang, "discardChangesTitle"), t(lang, "discardChangesBody"), [
      { text: t(lang, "cancel"), style: "cancel" },
      { text: t(lang, "goBack"), onPress: onDiscard },
    ]);
  };

  // Closing the sheet from edit mode goes through the same check.
  const handleSheetClose = () => {
    if (mode === "edit") {
      askDiscardChanges(onClose);
    } else {
      onClose();
    }
  };
  // Saving asks first, as on the old detail page, then hands the edited
  // task back to the Week page, which saves it and closes the modal.
  const save = () => {
    Alert.alert(t(lang, "updateConfirm").replace("{item}", t(lang, "itemTask")), undefined, [
      { text: t(lang, "goBack"), style: "cancel" },
      {
        text: t(lang, "confirm"),
        onPress: () =>
          onSave({
            ...task,
            title: editTitle.trim() || task.title,
            deadline: editDeadline.trim() || undefined,
            note: editNote.trim() || undefined,
            // The list and week come from the pickers. Done is NOT
            // changed here — it stays as it was (the Done/To do button
            // in view mode is the only way to tick it).
            list: editList,
            week: editWeek,
            // Only the fields of the currently selected type are
            // written. The others keep whatever the task already had
            // (spread above), so switching the Type away from a list
            // never clears its value.
            ...(isEditPriority ? { priority: editPriority } : {}),
            ...(isEditDated ? { day: editDay, time: editTime.trim() || undefined } : {}),
            ...(isEditReminder ? { remindTime: editRemindTime.trim() || undefined } : {}),
          }),
      },
    ]);
  };

  const chip = (selected: boolean, label: string, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={onPress}
      className={`rounded-full px-4 py-2 border ${
        selected
          ? "bg-[#386641] dark:bg-[#A8BFA5] border-[#386641] dark:border-[#A8BFA5]"
          : "bg-[#FAF7EC] dark:bg-[#1C3320] border-[#A7C957] dark:border-[#2A4A2C]"
      }`}
    >
      <Text className={`font-nunito-semibold ${selected ? "text-white dark:text-[#0F1E12]" : "text-[#1B2A1D] dark:text-[#F2EDE3]"}`}>
        {label}
      </Text>
    </Pressable>
  );

  // One read-only field row: small muted label above the value. Unset
  // optional fields show "Not set" — no value is ever invented.
  const field = (label: string, value: string) => (
    <View className="mb-3">
      <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]">{label}</Text>
      <Text className={`text-base mt-0.5 ${task.done ? "text-gray-400 dark:text-[#7A8F78]" : "text-[#1B2A1D] dark:text-[#F2EDE3]"}`}>
        {value}
      </Text>
    </View>
  );

  return (
    <BottomSheetModal
      visible={task !== null}
      onClose={handleSheetClose}
      // The edit form has dropdown pickers (list + week), which need the
      // fixed tall sheet so their menus have room to open. View mode
      // sizes to its content, as before.
      hasDropdown={mode === "edit"}
      footer={
        mode === "view" ? (
          <Pressable
            onPress={() => onToggleDone(task.id)}
            className={`rounded-full px-4 py-3 items-center ${
              task.done
                ? "border border-[#386641] dark:border-[#A8BFA5]"
                : "bg-[#386641] dark:bg-[#A8BFA5]"
            }`}
          >
            <Text
              className={`text-base font-nunito-semibold ${
                task.done ? "text-[#386641] dark:text-[#A8BFA5]" : "text-white dark:text-[#0F1E12]"
              }`}
            >
              {task.done ? t(lang, "toDo") : t(lang, "done")}
            </Text>
          </Pressable>
        ) : undefined
      }
    >
      {mode === "view" ? (
        <View className="relative">
          <View className="flex-row items-center mb-4">
            <Text className={`flex-1 text-2xl font-nunito-bold ${titleClass}`}>{task.title}</Text>
            <PressIcon
              name="more"
              onPress={() => setMenuOpen(!menuOpen)}
              size={20}
              color="#386641"
              darkColor="#A8BFA5"
              pressableClassName="ml-2 px-2 py-1"
            />
          </View>
          {menuOpen ? (
            <>
              {/* Backdrop: tapping anywhere outside the menu closes it,
                  without picking Edit or Delete. The menu itself sits
                  above it (z-50), so its own buttons still work. */}
              <Pressable onPress={() => setMenuOpen(false)} className="absolute inset-0 z-40 bg-transparent" />
              <View className="absolute right-0 top-12 z-50 w-40 bg-[#F2E8CF] dark:bg-[#A8BFA5] border border-[#E8DFC8] dark:border-[#2A4A2C] rounded-2xl overflow-hidden shadow-lg">
                <Pressable
                  onPress={openEdit}
                  className="px-4 py-3 border-b border-[#E3D9BC] dark:border-[#2A4A2C]"
                >
                  <Text className="text-base text-[#1B2A1D] dark:text-[#0F1E12]">{t(lang, "edit")}</Text>
                </Pressable>
                <Pressable onPress={askDelete} className="px-4 py-3">
                  <Text className="text-base text-red-600 dark:text-red-800">{t(lang, "delete")}</Text>
                </Pressable>
              </View>
            </>
          ) : null}
          {field(t(lang, "list"), listName ?? t(lang, "notSet"))}
          {field(t(lang, "priority"), task.priority ? `${task.priority}/5` : t(lang, "notSet"))}
          {field(t(lang, "deadline"), task.deadline ? formatDeadline(task.deadline, lang) : t(lang, "notSet"))}
          {/* Meetings show when they happen in their own field — the
              meeting time is not a deadline. Only for tasks with a day
              and/or time (dated lists); other tasks show no such row. */}
          {when ? field(t(lang, "meetingAt"), when) : null}
          {field(t(lang, "remindTime"), task.remindTime ?? t(lang, "notSet"))}
          {field(t(lang, "note"), task.note ? task.note : t(lang, "notSet"))}
          {field(t(lang, "created"), formatTimestamp(task.createdAt, lang) ?? t(lang, "notSet"))}
          {field(t(lang, "updated"), formatTimestamp(task.updatedAt, lang) ?? t(lang, "notSet"))}
        </View>
      ) : (
        <View>
          <Pressable onPress={() => askDiscardChanges(() => setMode("view"))} className="self-start mb-4">
            <Text className="text-base text-[#386641] dark:text-[#A8BFA5]">← {t(lang, "back")}</Text>
          </Pressable>
          <Text className="text-xl font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-4">{t(lang, "taskDetails")}</Text>
          {/* Title: a normal single-line input, same height as the
              picker rows (h-12), text vertically centred. No explicit
              lineHeight — on iOS it pushed the text down in the field. */}
          <View className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 mb-4 border border-[#A7C957] dark:border-[#2A4A2C] flex-row items-center">
            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
              textAlignVertical="center"
              className="flex-1 text-lg text-[#1B2A1D] dark:text-[#F2EDE3]"
            />
          </View>
          {/* List picker (same dropdown pattern as the add form's Type
              picker). Shows the task's current list when edit opens. */}
          <View className="relative mb-2">
            <Pressable
              onPress={() => setListMenuOpen((o) => !o)}
              className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
            >
              <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">
                {t(lang, "taskType")}: {editListName}
              </Text>
              <AnimatedChevron open={listMenuOpen} size={16} color="#386641" darkColor="#A8BFA5" />
            </Pressable>
            {listMenuOpen ? (
              <View className="absolute top-full left-0 right-0 z-50 shadow-lg bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl mt-2 overflow-hidden">
                <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
                {lists.map((option, i) => {
                  const isSelected = option.id === editList;
                  return (
                    <Pressable
                      key={option.id}
                      onPress={() => {
                        setEditList(option.id);
                        setListMenuOpen(false);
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
              </View>
            ) : null}
          </View>
          {/* Week picker (same dropdown pattern as the add form's Week
              picker). Shows the task's current week when edit opens. */}
          <View className="relative mb-4">
            <Pressable
              onPress={() => setWeekMenuOpen((o) => !o)}
              className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
            >
              <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">
                {t(lang, "week")}: {weekLabel(editWeek)}
              </Text>
              <AnimatedChevron open={weekMenuOpen} size={16} color="#386641" darkColor="#A8BFA5" />
            </Pressable>
            {weekMenuOpen ? (
              <View className="absolute top-full left-0 right-0 z-50 shadow-lg bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl mt-2 overflow-hidden">
                <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
                {editWeekOptions.map((option, i) => {
                  const isSelected = option === editWeek;
                  return (
                    <Pressable
                      key={option}
                      onPress={() => {
                        setEditWeek(option);
                        setWeekMenuOpen(false);
                      }}
                      className={`flex-row items-center px-4 py-3 ${
                        i < editWeekOptions.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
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
              </View>
            ) : null}
          </View>
          {/* List-specific fields, same pattern as the add form: shown
              for the Type picked above, and swapped live when it
              changes. Priorities shows the priority slider, a dated
              list (Meetings, or a custom dated list) shows day + time,
              Reminders shows the remind-at time. To-do and custom week
              lists show no extra fields. */}
          {isEditDated ? (
            <View className="flex-row gap-2 mb-4">
              <View className="flex-1 relative">
                <Pressable
                  onPress={() => setDayMenuOpen((o) => !o)}
                  className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
                >
                  <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{dayShort(editDay, lang)}</Text>
                  <AnimatedChevron open={dayMenuOpen} size={16} color="#386641" darkColor="#A8BFA5" />
                </Pressable>
                {dayMenuOpen ? (
                  <View className="absolute top-full left-0 right-0 z-50 shadow-lg bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl mt-2 overflow-hidden">
                    <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
                    {DAYS.map((d, i) => (
                      <Pressable
                        key={d}
                        onPress={() => {
                          setEditDay(d);
                          setDayMenuOpen(false);
                        }}
                        className={`flex-row items-center px-4 py-3 ${
                          i < DAYS.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
                        }`}
                      >
                        <Text
                          className={`text-base ${
                            d === editDay
                              ? "text-[#386641] dark:text-[#A8BFA5] font-nunito-semibold"
                              : "text-[#1B2A1D] dark:text-[#F2EDE3]"
                          }`}
                        >
                          {dayShort(d, lang)}
                        </Text>
                      </Pressable>
                    ))}
                    </ScrollView>
                  </View>
                ) : null}
              </View>
              <TextInput
                value={editTime}
                onChangeText={setEditTime}
                placeholder="10:00"
                placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
                keyboardType="numbers-and-punctuation"
                className="flex-1 bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border border-[#A7C957] dark:border-[#2A4A2C] text-[#1B2A1D] dark:text-[#F2EDE3]"
              />
            </View>
          ) : null}

          {isEditPriority ? (
            <View className="mb-4">
              <PrioritySlider value={editPriority} onChange={setEditPriority} />
            </View>
          ) : null}

          {isEditReminder ? (
            <View className="mb-4">
              <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-1 px-1">{t(lang, "remindTime")}</Text>
              <TextInput
                value={editRemindTime}
                onChangeText={setEditRemindTime}
                placeholder="10:00"
                placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
                keyboardType="numbers-and-punctuation"
                className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border border-[#A7C957] dark:border-[#2A4A2C] text-[#1B2A1D] dark:text-[#F2EDE3]"
              />
            </View>
          ) : null}

          <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "deadline")}</Text>
          <TextInput
            value={editDeadline}
            onChangeText={setEditDeadline}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
            className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 mb-2 text-base border border-[#A7C957] dark:border-[#2A4A2C] text-[#1B2A1D] dark:text-[#F2EDE3]"
          />
          <View className="flex-row gap-2 mb-4">
            {chip(editDeadline === today, t(lang, "today"), () => setEditDeadline(today))}
            {chip(editDeadline === tomorrow, t(lang, "tomorrow"), () => setEditDeadline(tomorrow))}
            {chip(editDeadline === "", t(lang, "noDeadline"), () => setEditDeadline(""))}
          </View>
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "note")}</Text>
          <TextInput
            value={editNote}
            onChangeText={setEditNote}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
            className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 py-3 mb-4 text-base border border-[#A7C957] dark:border-[#2A4A2C] text-[#1B2A1D] dark:text-[#F2EDE3]"
            style={{ minHeight: 100, lineHeight: 24 }}
          />
          <Pressable onPress={save} className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center mb-2">
            <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "save")}</Text>
          </Pressable>
        </View>
      )}
    </BottomSheetModal>
  );
}
