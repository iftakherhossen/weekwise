import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomSheetModal from "../../../components/BottomSheetModal";
import { PressIcon } from "../../../components/AnimatedGlyph";
import { useToast } from "../../../components/Toast";
import { getLanguage, localeFor, t, useLanguage } from "../../../i18n/strings";
import { DEFAULT_RULES, loadRules, saveRules } from "../../../storage/rules";
import { loadProfile, type Language, type StartDay } from "../../../storage/settings";
import { loadTasks } from "../../../storage/tasks";
import { useResponsive } from "../../../utils/responsive";
import {
  closeOutWeekIfNeeded,
  perfectStreak,
  taskWeek,
  weekStartISO,
  type WeekResult,
} from "../../../storage/weekHistory";
import type { Rule, Task } from "../../../types";

const CYCLE_OPTIONS: { id: Rule["cycle"]; key: "everyWeek" | "every2" | "every4" | "every5" }[] = [
  { id: "weekly", key: "everyWeek" },
  { id: "2", key: "every2" },
  { id: "4", key: "every4" },
  { id: "5", key: "every5" },
];

// Today's date as a local YYYY-MM-DD string.
const todayISO = () => {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};

// A YYYY-MM-DD date as a short local date (e.g. "26 Dec").
const formatShortDate = (dateStr: string, lang: Language) => {
  const [y, m, d] = dateStr.split("-").map((x) => parseInt(x, 10));
  if ([y, m, d].some((n) => Number.isNaN(n))) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString(localeFor(lang), { day: "numeric", month: "short" });
};

const cycleLabel = (rule: Rule, lang: Language) => {
  if (rule.cycle === "custom-weeks") {
    return t(lang, "everyNWeeks").replace("{n}", String(rule.cycleWeeks ?? 2));
  }
  if (rule.cycle === "custom-dates") {
    const start = rule.startDate ? formatShortDate(rule.startDate, lang) : "";
    const end = rule.endDate ? formatShortDate(rule.endDate, lang) : "";
    return t(lang, "dateRange").replace("{start}", start).replace("{end}", end);
  }
  return t(lang, CYCLE_OPTIONS.find((o) => o.id === rule.cycle)?.key ?? "everyWeek");
};

// The rule statements on a card. Old rules only have `text`, so fall back
// to a single-item list from it.
const ruleItems = (rule: Rule): string[] =>
  rule.items && rule.items.length > 0 ? rule.items : rule.text ? [rule.text] : [];

// A rule's title. Titles are always set when a rule is saved or migrated,
// so this only falls back to a plain "Rule" as a safety net — never to the
// rule text.
const ruleTitle = (rule: Rule): string => rule.title ?? "Rule";

// The next auto-numbered title, "Rule {N}": one past the highest N already
// used by a title matching "Rule N" (in any of the app's languages), so the
// count keeps increasing even if a rule was deleted. The rule being edited
// (if any) is left out, so clearing its title keeps its own number.
const nextRuleTitle = (list: Rule[], excludeId: string | null, lang: Language): string => {
  let max = 0;
  for (const r of list) {
    if (excludeId && r.id === excludeId) continue;
    const m = /^(?:Rule|নিয়ম|Sääntö) ([0-9]+)$/.exec(r.title ?? "");
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return t(lang, "ruleNumber").replace("{n}", String(max + 1));
};

export default function RulesScreen() {
  const [rules, setRules] = useState<Rule[]>(DEFAULT_RULES);
  const [loaded, setLoaded] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<WeekResult[]>([]);
  const [startDay, setStartDay] = useState<StartDay>("mon");
  // One modal form serves both Add and Edit. editingId is null when adding.
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formItems, setFormItems] = useState<string[]>([]);
  const [formItemInput, setFormItemInput] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formReward, setFormReward] = useState("");
  const [formCycle, setFormCycle] = useState<"weekly" | "2" | "4" | "5" | "custom">("weekly");
  const [customKind, setCustomKind] = useState<"weeks" | "dates">("weeks");
  const [formCycleWeeks, setFormCycleWeeks] = useState("");
  const [formStartDate, setFormStartDate] = useState("");
  const [formEndDate, setFormEndDate] = useState("");
  const [itemFocused, setItemFocused] = useState(false);
  const [titleFocused, setTitleFocused] = useState(false);
  const [rewardFocused, setRewardFocused] = useState(false);
  const [weeksFocused, setWeeksFocused] = useState(false);
  const [startFocused, setStartFocused] = useState(false);
  const [endFocused, setEndFocused] = useState(false);
  const [optionsRule, setOptionsRule] = useState<Rule | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  // Responsive sizing (breakpoints, content width, font sizes) that
  // re-renders when the window size changes (rotate, fold/unfold).
  const resp = useResponsive();
  // Revisiting this page always opens it from the top (see the focus
  // effect below).
  const scrollRef = useRef<ScrollView | null>(null);
  const lang = useLanguage();
  const router = useRouter();
  const { showToast } = useToast();

  const refresh = useCallback(async () => {
    const [savedTasks, savedProfile] = await Promise.all([loadTasks(), loadProfile()]);
    const list = savedTasks ?? [];
    const day = savedProfile?.startDay ?? "mon";
    setHistory(await closeOutWeekIfNeeded(list, day));
    setStartDay(day);
    // Rule progress counts this week's tasks only (a rollover may have
    // replaced the stored list, so reload it fresh).
    const fresh = (await loadTasks()) ?? [];
    const thisStart = weekStartISO(new Date(), day);
    setTasks(fresh.filter((t) => taskWeek(t, thisStart) === thisStart));
  }, []);

  // Load saved rules and this week's tasks once when the screen first opens.
  useEffect(() => {
    (async () => {
      const saved = await loadRules((n) =>
        t(lang, "ruleNumber").replace("{n}", String(n))
      );
      if (saved) setRules(saved);
      await refresh();
      setLoaded(true);
    })();
  }, [refresh, lang]);

  // Reload tasks and week history whenever this page gains focus.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // Revisiting this page always opens it from the top: the page scrolls
  // back to the top instead of staying where it was left.
  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  // Save rules on the phone every time they change (after the first load).
  // A failed save is reported with an error toast.
  useEffect(() => {
    if (loaded) {
      saveRules(rules).then((ok) => {
        if (!ok) showToast(t(getLanguage(), "saveFailed"), "error");
      });
    }
  }, [rules, loaded]);

  const total = tasks.length;
  const done = tasks.filter((t) => t.done).length;
  const remaining = total - done;
  const perfectNow = total > 0 && remaining === 0;
  const streak = perfectStreak(history);

  const openAddRule = () => {
    setEditingId(null);
    setFormItems([]);
    setFormItemInput("");
    setFormTitle("");
    setFormReward("");
    setFormCycle("weekly");
    setCustomKind("weeks");
    setFormCycleWeeks("");
    setFormStartDate(todayISO());
    setFormEndDate("");
    setModalOpen(true);
  };

  const openEditRule = (rule: Rule) => {
    setEditingId(rule.id);
    setFormItems(ruleItems(rule));
    setFormItemInput("");
    setFormTitle(ruleTitle(rule));
    setFormReward(rule.reward);
    if (rule.cycle === "custom-weeks") {
      setFormCycle("custom");
      setCustomKind("weeks");
      setFormCycleWeeks(String(rule.cycleWeeks ?? 2));
    } else if (rule.cycle === "custom-dates") {
      setFormCycle("custom");
      setCustomKind("dates");
      setFormStartDate(rule.startDate ?? todayISO());
      setFormEndDate(rule.endDate ?? rule.startDate ?? todayISO());
    } else {
      setFormCycle(rule.cycle);
      setCustomKind("weeks");
      setFormCycleWeeks("");
    }
    setModalOpen(true);
  };

  const closeModal = () => setModalOpen(false);

  // The rule form as it was when the modal opened.
  const openedFormRef = useRef<{ title: string; items: string[]; itemInput: string; reward: string; cycle: string; customKind: string; cycleWeeks: string; startDate: string; endDate: string } | null>(null);

  // Snapshot the form when the modal opens, so the dirty check compares
  // against exactly what openAddRule/openEditRule left in the form.
  useEffect(() => {
    if (modalOpen) {
      openedFormRef.current = {
        title: formTitle,
        items: formItems,
        itemInput: formItemInput,
        reward: formReward,
        cycle: formCycle,
        customKind,
        cycleWeeks: formCycleWeeks,
        startDate: formStartDate,
        endDate: formEndDate,
      };
    }
    // Only the open matters — read from the render that opened the modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen]);

  // Has the rule form changed since the modal opened?
  const isRuleFormDirty = (): boolean => {
    const snap = openedFormRef.current;
    if (!snap) return false;
    return (
      formTitle !== snap.title ||
      formItems.length !== snap.items.length ||
      formItems.some((item, i) => item !== snap.items[i]) ||
      formItemInput !== snap.itemInput ||
      formReward !== snap.reward ||
      formCycle !== snap.cycle ||
      customKind !== snap.customKind ||
      formCycleWeeks !== snap.cycleWeeks ||
      formStartDate !== snap.startDate ||
      formEndDate !== snap.endDate
    );
  };

  // Closing the rule form with unsaved changes asks first.
  const askCloseRuleModal = () => {
    if (!isRuleFormDirty()) {
      closeModal();
      return;
    }
    Alert.alert(t(lang, "discardChangesTitle"), t(lang, "discardChangesBody"), [
      { text: t(lang, "cancel"), style: "cancel" },
      { text: t(lang, "goBack"), onPress: () => closeModal() },
    ]);
  };

  const addFormItem = () => {
    const line = formItemInput.trim();
    if (!line) return;
    setFormItems((prev) => [...prev, line]);
    setFormItemInput("");
  };

  const removeFormItem = (index: number) => {
    setFormItems((prev) => prev.filter((_, i) => i !== index));
  };

  const doSaveRule = () => {
    const items = formItems.map((s) => s.trim()).filter(Boolean);
    if (items.length === 0) return;
    const text = items[0];
    let cycle: Rule["cycle"] = formCycle === "custom" ? "custom-weeks" : formCycle;
    let cycleWeeks: number | undefined;
    let startDate: string | undefined;
    let endDate: string | undefined;
    if (formCycle === "custom") {
      if (customKind === "weeks") {
        const n = parseInt(formCycleWeeks, 10);
        cycle = "custom-weeks";
        cycleWeeks = Number.isNaN(n) ? 2 : Math.min(52, Math.max(1, n));
      } else {
        cycle = "custom-dates";
        startDate = formStartDate.trim() || todayISO();
        endDate = formEndDate.trim() || startDate;
      }
    }
    const reward = formReward.trim() || "A small treat";
    const title = formTitle.trim() || nextRuleTitle(rules, editingId, lang);
    if (editingId) {
      setRules((prev) =>
        prev.map((r) =>
          r.id === editingId
            ? { ...r, title, text, items, reward, cycle, cycleWeeks, startDate, endDate }
            : r
        )
      );
    } else {
      const rule: Rule = {
        id: `rule-${Date.now()}`,
        title,
        text,
        items,
        cycle,
        cycleWeeks,
        startDate,
        endDate,
        reward,
        paused: false,
      };
      setRules((prev) => [...prev, rule]);
    }
    closeModal();
    showToast(t(lang, editingId ? "ruleEdited" : "ruleAdded"), "success");
  };

  // Saving an edit asks first: "This rule will be changed. Tap Confirm to
  // save, or Go back to keep editing." Go back leaves the form open so the
  // user can keep editing. Adding a brand-new rule needs no confirmation.
  const saveRule = () => {
    if (!editingId) {
      doSaveRule();
      return;
    }
    Alert.alert(
      t(lang, "updateConfirm").replace("{item}", t(lang, "itemRule")),
      undefined,
      [
        { text: t(lang, "goBack"), style: "cancel" },
        { text: t(lang, "confirm"), onPress: () => doSaveRule() },
      ]
    );
  };

  const togglePaused = (id: string) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, paused: !r.paused } : r)));
  };

  // Tapping the badge opens the options sheet for that rule.
  const openOptions = (rule: Rule) => {
    setOptionsRule(rule);
    setOptionsOpen(true);
  };

  const deleteRule = (rule: Rule) => {
    Alert.alert(t(lang, "deleteRuleTitle"), t(lang, "deleteRuleBody").replace("{text}", ruleTitle(rule)), [
      { text: t(lang, "cancel"), style: "cancel" },
      {
        text: t(lang, "delete"),
        style: "destructive",
        onPress: () => setRules((prev) => prev.filter((r) => r.id !== rule.id)),
      },
    ]);
  };

  const tasksLeftText = () =>
    t(lang, "tasksLeft")
      .replace("{remaining}", String(remaining))
      .replace("{taskWord}", t(lang, remaining === 1 ? "taskWordOne" : "taskWordMany"))
      .replace("{done}", String(done))
      .replace("{total}", String(total));

  const progressFor = (rule: Rule) => {
    if (rule.paused) return { text: t(lang, "inactive"), earned: false };
    if (rule.cycle === "weekly") {
      if (perfectNow) return { text: t(lang, "earned"), earned: true };
      if (total === 0) return { text: t(lang, "addTasksToStart"), earned: false };
      return { text: tasksLeftText(), earned: false };
    }
    if (rule.cycle === "custom-dates") {
      // Inside the date range it behaves like a weekly rule; outside the
      // range it just shows the range, with no progress count.
      const today = todayISO();
      const start = rule.startDate ?? "";
      const end = rule.endDate ?? "";
      const inRange = !start || !end || (today >= start && today <= end);
      if (inRange) {
        if (perfectNow) return { text: t(lang, "earned"), earned: true };
        if (total === 0) return { text: t(lang, "addTasksToStart"), earned: false };
        return { text: tasksLeftText(), earned: false };
      }
      return { text: cycleLabel(rule, lang), earned: false };
    }
    // Multi-week rules (2 / 4 / 5 or custom-weeks): perfect-week streak.
    const n =
      rule.cycle === "custom-weeks" ? (rule.cycleWeeks ?? 2) : parseInt(rule.cycle, 10);
    if (streak >= n)
      return { text: t(lang, "earnedStreak").replace("{streak}", String(streak)), earned: true };
    return {
      text: t(lang, "perfectWeeks").replace("{streak}", String(streak)).replace("{n}", String(n)),
      earned: false,
    };
  };

  const inputClass = (focused: boolean) =>
    `bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border text-[#1B2A1D] dark:text-[#F2EDE3] ${
      focused ? "border-[#386641] dark:border-[#A8BFA5]" : "border-[#A7C957] dark:border-[#2A4A2C]"
    }`;

  return (
    <View
      className="flex-1 bg-[#F2E8CF] dark:bg-[#0F1E12]"
      style={{ paddingTop: Math.max(48, insets.top + 12) }}
    >
      <ScrollView
        ref={scrollRef}
        className={`flex-1 ${resp.padClass}`}
        style={resp.contentStyle}
        contentContainerStyle={{ paddingBottom: 24 }}
        removeClippedSubviews
      >
      <Pressable onPress={() => router.back()} className="self-start mb-4">
        <Text className="text-base text-[#386641] dark:text-[#A8BFA5]">← {t(lang, "back")}</Text>
      </Pressable>
      <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3]`}>{t(lang, "rulesTitle")}</Text>
      <Text className="text-gray-500 dark:text-[#A8BFA5] mb-4">{t(lang, "rulesSubtitle")}</Text>

      <Pressable
        onPress={openAddRule}
        className="bg-[#386641] dark:bg-[#A8BFA5] rounded-2xl py-3 items-center mb-4"
      >
        <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "addRule")}</Text>
      </Pressable>

      <View className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-4 mb-4">
        <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">
          {perfectNow ? t(lang, "zeroLeft") : total === 0 ? t(lang, "noTasksYet") : tasksLeftText()}
        </Text>
        {streak > 0 ? (
          <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mt-1">
            {t(lang, "streakLine")
              .replace("{streak}", String(streak))
              .replace("{weekWord}", t(lang, streak === 1 ? "weekWordOne" : "weekWordMany"))}
          </Text>
        ) : null}
      </View>

      {rules.map((rule) => {
        const progress = progressFor(rule);
        return (
          <View
            key={rule.id}
            className={`rounded-2xl px-4 py-3 mb-2 bg-[#FAF7EC] dark:bg-[#1C3320] shadow-md ${
              rule.paused ? "opacity-60" : "border border-[#6A994E]"
            }`}
          >
            <View className="flex-row items-start justify-between gap-2">
              <Text className="text-lg font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] flex-1">
                {ruleTitle(rule)}
              </Text>
              <PressIcon
                name="more"
                onPress={() => openOptions(rule)}
                size={24}
                color="#1B2A1D"
                darkColor="#F2EDE3"
                hitSlop={8}
                pressableClassName="px-2 py-1"
              />
            </View>
            <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mt-2">
              {t(lang, "rulesLabel")}
            </Text>
            <View className="pl-4">
              {ruleItems(rule).map((item, i) => (
                <View key={i} className="flex-row">
                  <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mr-2">
                    •
                  </Text>
                  <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] flex-1">
                    {item}
                  </Text>
                </View>
              ))}
            </View>
            <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mt-2">
              {t(lang, "recurrence")}
            </Text>
            <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]">
              {cycleLabel(rule, lang)}
            </Text>
            <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mt-2">
              {t(lang, "rewardTitle")}
            </Text>
            <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]">
              {rule.reward}
            </Text>
            <Text
              className={`text-sm mt-2 ${
                progress.earned
                  ? "text-[#386641] dark:text-[#A8BFA5] font-nunito-semibold"
                  : "text-gray-500 dark:text-[#A8BFA5]"
              }`}
            >
              {progress.text}
            </Text>
            <View className="flex-row justify-end mt-2">
              <View
                className={`rounded-full px-3 py-1 ${
                  rule.paused
                    ? "bg-gray-200 dark:bg-[#2A4A2C]"
                    : "bg-[#386641] dark:bg-[#A8BFA5]"
                }`}
              >
                <Text
                  className={`text-sm font-nunito-semibold ${
                    rule.paused
                      ? "text-gray-600 dark:text-[#A8BFA5]"
                      : "text-white dark:text-[#0F1E12]"
                  }`}
                >
                  {rule.paused ? t(lang, "inactive") : t(lang, "active")}
                </Text>
              </View>
            </View>
          </View>
        );
      })}
      </ScrollView>
      <BottomSheetModal visible={modalOpen} onClose={askCloseRuleModal}>
        <Text className="text-lg font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-3">
          {editingId ? t(lang, "editRule") : t(lang, "addRule")}
        </Text>
        <TextInput
          value={formTitle}
          onChangeText={setFormTitle}
          onFocus={() => setTitleFocused(true)}
          onBlur={() => setTitleFocused(false)}
          placeholder={t(lang, "ruleTitlePlaceholder")}
          placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
          className={`${inputClass(titleFocused)} mb-2`}
        />
        <View className="flex-row gap-2 mb-2">
          <TextInput
            value={formItemInput}
            onChangeText={setFormItemInput}
            onFocus={() => setItemFocused(true)}
            onBlur={() => setItemFocused(false)}
            onSubmitEditing={addFormItem}
            placeholder={t(lang, "rulePlaceholder")}
            placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
            className={`${inputClass(itemFocused)} flex-1`}
          />
          <Pressable
            onPress={addFormItem}
            className="bg-[#386641] dark:bg-[#A8BFA5] rounded-2xl px-4 items-center justify-center"
          >
            <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "add")}</Text>
          </Pressable>
        </View>
        {formItems.map((item, i) => (
          <View
            key={i}
            className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 py-2 mb-2"
          >
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] mr-2">•</Text>
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] flex-1">{item}</Text>
            <PressIcon
              name="close"
              onPress={() => removeFormItem(i)}
              size={16}
              color="#386641"
              darkColor="#A8BFA5"
              pressableClassName="px-2 py-1"
            />
          </View>
        ))}
        <TextInput
          value={formReward}
          onChangeText={setFormReward}
          onFocus={() => setRewardFocused(true)}
          onBlur={() => setRewardFocused(false)}
          placeholder={t(lang, "rewardPlaceholder")}
          placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
          className={`${inputClass(rewardFocused)} mb-2`}
        />
        <View className="flex-row flex-wrap gap-2 mb-2">
          {CYCLE_OPTIONS.map((option) => {
            const selected = formCycle === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => setFormCycle(option.id)}
                className={`rounded-full px-4 py-2 border ${
                  selected
                    ? "bg-[#386641] dark:bg-[#A8BFA5] border-[#386641] dark:border-[#A8BFA5]"
                    : "bg-[#FAF7EC] dark:bg-[#1C3320] border-[#A7C957] dark:border-[#2A4A2C]"
                }`}
              >
                <Text
                  className={`font-nunito-semibold ${
                    selected ? "text-white dark:text-[#0F1E12]" : "text-[#1B2A1D] dark:text-[#F2EDE3]"
                  }`}
                >
                  {t(lang, option.key)}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setFormCycle("custom")}
            className={`rounded-full px-4 py-2 border ${
              formCycle === "custom"
                ? "bg-[#386641] dark:bg-[#A8BFA5] border-[#386641] dark:border-[#A8BFA5]"
                : "bg-[#FAF7EC] dark:bg-[#1C3320] border-[#A7C957] dark:border-[#2A4A2C]"
            }`}
          >
            <Text
              className={`font-nunito-semibold ${
                formCycle === "custom" ? "text-white dark:text-[#0F1E12]" : "text-[#1B2A1D] dark:text-[#F2EDE3]"
              }`}
            >
              {t(lang, "custom")}
            </Text>
          </Pressable>
        </View>
        {formCycle === "custom" ? (
          <View>
            <View className="flex-row gap-2 mb-2">
              <Pressable
                onPress={() => setCustomKind("weeks")}
                className={`flex-1 rounded-full px-4 py-2 border items-center ${
                  customKind === "weeks"
                    ? "bg-[#386641] dark:bg-[#A8BFA5] border-[#386641] dark:border-[#A8BFA5]"
                    : "bg-[#FAF7EC] dark:bg-[#1C3320] border-[#A7C957] dark:border-[#2A4A2C]"
                }`}
              >
                <Text
                  className={`font-nunito-semibold ${
                    customKind === "weeks" ? "text-white dark:text-[#0F1E12]" : "text-[#1B2A1D] dark:text-[#F2EDE3]"
                  }`}
                >
                  {t(lang, "weeks")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setCustomKind("dates");
                  if (!formStartDate) setFormStartDate(todayISO());
                }}
                className={`flex-1 rounded-full px-4 py-2 border items-center ${
                  customKind === "dates"
                    ? "bg-[#386641] dark:bg-[#A8BFA5] border-[#386641] dark:border-[#A8BFA5]"
                    : "bg-[#FAF7EC] dark:bg-[#1C3320] border-[#A7C957] dark:border-[#2A4A2C]"
                }`}
              >
                <Text
                  className={`font-nunito-semibold ${
                    customKind === "dates" ? "text-white dark:text-[#0F1E12]" : "text-[#1B2A1D] dark:text-[#F2EDE3]"
                  }`}
                >
                  {t(lang, "dates")}
                </Text>
              </Pressable>
            </View>
            {customKind === "weeks" ? (
              <TextInput
                value={formCycleWeeks}
                onChangeText={setFormCycleWeeks}
                onFocus={() => setWeeksFocused(true)}
                onBlur={() => setWeeksFocused(false)}
                placeholder={t(lang, "weeksPlaceholder")}
                placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
                keyboardType="number-pad"
                className={`${inputClass(weeksFocused)} mb-2`}
              />
            ) : (
              <View>
                <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-1">{t(lang, "startDate")}</Text>
                <TextInput
                  value={formStartDate}
                  onChangeText={setFormStartDate}
                  onFocus={() => setStartFocused(true)}
                  onBlur={() => setStartFocused(false)}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
                  className={`${inputClass(startFocused)} mb-2`}
                />
                <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-1">{t(lang, "endDate")}</Text>
                <TextInput
                  value={formEndDate}
                  onChangeText={setFormEndDate}
                  onFocus={() => setEndFocused(true)}
                  onBlur={() => setEndFocused(false)}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
                  className={`${inputClass(endFocused)} mb-2`}
                />
              </View>
            )}
          </View>
        ) : null}
        <Pressable
          onPress={saveRule}
          className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center"
        >
          <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">
            {editingId ? t(lang, "save") : t(lang, "addRuleButton")}
          </Text>
        </Pressable>
      </BottomSheetModal>
      <BottomSheetModal visible={optionsOpen} onClose={() => setOptionsOpen(false)}>
        {optionsRule ? (
          <View>
            <Text className="text-lg font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-3">
              {ruleTitle(optionsRule)}
            </Text>
            <Pressable
              onPress={() => {
                const r = optionsRule;
                setOptionsOpen(false);
                Alert.alert(t(lang, "editWarning"), undefined, [
                  { text: t(lang, "cancel"), style: "cancel" },
                  { text: t(lang, "continue"), onPress: () => openEditRule(r) },
                ]);
              }}
              className="bg-[#386641] dark:bg-[#A8BFA5] rounded-2xl py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "edit")}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                togglePaused(optionsRule.id);
                setOptionsOpen(false);
              }}
              className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl py-3 items-center mb-2 border border-[#A7C957] dark:border-[#2A4A2C]"
            >
              <Text className="text-[#1B2A1D] dark:text-[#F2EDE3] font-nunito-semibold">
                {optionsRule.paused ? t(lang, "markActive") : t(lang, "markInactive")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const r = optionsRule;
                setOptionsOpen(false);
                deleteRule(r);
              }}
              className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl py-3 items-center border border-[#A7C957] dark:border-[#2A4A2C]"
            >
              <Text className="text-red-500 dark:text-red-400 font-nunito-semibold">{t(lang, "delete")}</Text>
            </Pressable>
          </View>
        ) : null}
      </BottomSheetModal>
    </View>
  );
}
