import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { t, useLanguage } from "../i18n/strings";
import { DEFAULT_RULES, loadRules, saveRules } from "../storage/rules";
import { loadProfile, type StartDay } from "../storage/settings";
import { loadTasks } from "../storage/tasks";
import {
  closeOutWeekIfNeeded,
  perfectStreak,
  type WeekResult,
} from "../storage/weekHistory";
import type { Rule, Task } from "../types";

const CYCLE_OPTIONS: { id: Rule["cycle"]; key: "everyWeek" | "every2" | "every4" | "every5" }[] = [
  { id: "weekly", key: "everyWeek" },
  { id: "2", key: "every2" },
  { id: "4", key: "every4" },
  { id: "5", key: "every5" },
];

const cycleLabel = (cycle: Rule["cycle"], lang: ReturnType<typeof useLanguage>) =>
  t(lang, CYCLE_OPTIONS.find((o) => o.id === cycle)?.key ?? "everyWeek");

export default function RulesScreen() {
  const [rules, setRules] = useState<Rule[]>(DEFAULT_RULES);
  const [loaded, setLoaded] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<WeekResult[]>([]);
  const [startDay, setStartDay] = useState<StartDay>("mon");
  const [newText, setNewText] = useState("");
  const [newReward, setNewReward] = useState("");
  const [newCycle, setNewCycle] = useState<Rule["cycle"]>("weekly");
  const [textFocused, setTextFocused] = useState(false);
  const [rewardFocused, setRewardFocused] = useState(false);
  const { colorScheme } = useColorScheme();
  const lang = useLanguage();

  const refresh = useCallback(async () => {
    const [savedTasks, savedProfile] = await Promise.all([loadTasks(), loadProfile()]);
    const list = savedTasks ?? [];
    const day = savedProfile?.startDay ?? "mon";
    setTasks(list);
    setStartDay(day);
    setHistory(await closeOutWeekIfNeeded(list, day));
  }, []);

  // Load saved rules and this week's tasks once when the screen first opens.
  useEffect(() => {
    (async () => {
      const saved = await loadRules();
      if (saved) setRules(saved);
      await refresh();
      setLoaded(true);
    })();
  }, [refresh]);

  // Reload tasks and week history whenever this tab gains focus.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // Save rules on the phone every time they change (after the first load).
  useEffect(() => {
    if (loaded) saveRules(rules);
  }, [rules, loaded]);

  const total = tasks.length;
  const done = tasks.filter((t) => t.done).length;
  const remaining = total - done;
  const perfectNow = total > 0 && remaining === 0;
  const streak = perfectStreak(history);

  const addRule = () => {
    const text = newText.trim();
    if (!text) return;
    const rule: Rule = {
      id: `rule-${Date.now()}`,
      text,
      cycle: newCycle,
      reward: newReward.trim() || "A small treat",
      paused: false,
    };
    setRules((prev) => [...prev, rule]);
    setNewText("");
    setNewReward("");
  };

  const togglePaused = (id: string) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, paused: !r.paused } : r)));
  };

  const deleteRule = (rule: Rule) => {
    Alert.alert(t(lang, "deleteRuleTitle"), t(lang, "deleteRuleBody").replace("{text}", rule.text), [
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
    if (rule.paused) return { text: t(lang, "paused"), earned: false };
    if (rule.cycle === "weekly") {
      if (perfectNow) return { text: t(lang, "earned"), earned: true };
      if (total === 0) return { text: t(lang, "addTasksToStart"), earned: false };
      return { text: tasksLeftText(), earned: false };
    }
    const n = parseInt(rule.cycle, 10);
    if (streak >= n)
      return { text: t(lang, "earnedStreak").replace("{streak}", String(streak)), earned: true };
    return {
      text: t(lang, "perfectWeeks").replace("{streak}", String(streak)).replace("{n}", String(n)),
      earned: false,
    };
  };

  const inputClass = (focused: boolean) =>
    `bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 h-12 text-base border text-[#2B2D42] dark:text-[#EDEDE9] ${
      focused ? "border-[#0F3D2E] dark:border-[#8FAE7A]" : "border-[#8FAE7A] dark:border-[#3A5A40]"
    }`;

  return (
    <ScrollView
      className="flex-1 bg-[#EDEDE9] dark:bg-[#2B2D42] px-4 pt-12"
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      <Text className="text-2xl font-bold text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "rulesTitle")}</Text>
      <Text className="text-gray-500 dark:text-[#8FAE7A] mb-4">{t(lang, "rulesSubtitle")}</Text>

      <View className="bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-4 mb-4">
        <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">
          {perfectNow ? t(lang, "zeroLeft") : total === 0 ? t(lang, "noTasksYet") : tasksLeftText()}
        </Text>
        {streak > 0 ? (
          <Text className="text-sm text-gray-500 dark:text-[#8FAE7A] mt-1">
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
            className={`bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-2 ${
              rule.paused ? "opacity-60" : ""
            }`}
          >
            <Text className="text-base font-semibold text-[#2B2D42] dark:text-[#EDEDE9]">
              {rule.text}
            </Text>
            <Text className="text-sm text-gray-500 dark:text-[#8FAE7A] mt-1">
              {cycleLabel(rule.cycle, lang)} • {t(lang, "rewardLabel").replace("{reward}", rule.reward)}
            </Text>
            <Text
              className={`text-sm mt-1 ${
                progress.earned
                  ? "text-[#0F3D2E] dark:text-[#8FAE7A] font-semibold"
                  : "text-gray-500 dark:text-[#8FAE7A]"
              }`}
            >
              {progress.text}
            </Text>
            <View className="flex-row gap-2 mt-2">
              <Pressable
                onPress={() => togglePaused(rule.id)}
                className="rounded-full px-3 py-1 border border-[#8FAE7A] dark:border-[#3A5A40]"
              >
                <Text className="text-sm text-[#2B2D42] dark:text-[#EDEDE9]">
                  {rule.paused ? t(lang, "resume") : t(lang, "pause")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => deleteRule(rule)}
                className="rounded-full px-3 py-1 border border-[#8FAE7A] dark:border-[#3A5A40]"
              >
                <Text className="text-sm text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "delete")}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}

      <Text className="text-lg font-semibold mt-4 mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">
        {t(lang, "addRule")}
      </Text>
      <TextInput
        value={newText}
        onChangeText={setNewText}
        onFocus={() => setTextFocused(true)}
        onBlur={() => setTextFocused(false)}
        placeholder={t(lang, "rulePlaceholder")}
        placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
        className={`${inputClass(textFocused)} mb-2`}
      />
      <TextInput
        value={newReward}
        onChangeText={setNewReward}
        onFocus={() => setRewardFocused(true)}
        onBlur={() => setRewardFocused(false)}
        placeholder={t(lang, "rewardPlaceholder")}
        placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
        className={`${inputClass(rewardFocused)} mb-2`}
      />
      <View className="flex-row flex-wrap gap-2 mb-2">
        {CYCLE_OPTIONS.map((option) => {
          const selected = newCycle === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => setNewCycle(option.id)}
              className={`rounded-full px-4 py-2 border ${
                selected
                  ? "bg-[#0F3D2E] dark:bg-[#8FAE7A] border-[#0F3D2E] dark:border-[#8FAE7A]"
                  : "bg-white dark:bg-[#0F3D2E] border-[#8FAE7A] dark:border-[#3A5A40]"
              }`}
            >
              <Text
                className={`font-semibold ${
                  selected ? "text-white dark:text-[#2B2D42]" : "text-[#2B2D42] dark:text-[#EDEDE9]"
                }`}
              >
                {t(lang, option.key)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        onPress={addRule}
        className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-3 items-center"
      >
        <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "addRuleButton")}</Text>
      </Pressable>
    </ScrollView>
  );
}
