import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { dayShort, LANGUAGES, listDisplayName, setLanguage, t, useLanguage } from "../i18n/strings";
import { loadLists, LISTS_KEY } from "../storage/lists";
import { loadRules, RULES_KEY } from "../storage/rules";
import {
  DEFAULT_PROFILE,
  loadProfile,
  PROFILE_KEY,
  saveProfile,
  saveTheme,
  type NotifType,
  type ProfileSettings,
  type StartDay,
  type ThemeChoice,
} from "../storage/settings";
import { loadTasks, TASKS_KEY } from "../storage/tasks";
import { closeOutWeekIfNeeded, CURRENT_WEEK_KEY, HISTORY_KEY, type WeekResult } from "../storage/weekHistory";
import { buildWeeklySummary } from "../utils/summary";
import type { ListDef, Rule, Task } from "../types";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default function ProfileScreen() {
  const lang = useLanguage();
  const [profile, setProfile] = useState<ProfileSettings>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [lists, setLists] = useState<ListDef[]>([]);
  const [history, setHistory] = useState<WeekResult[]>([]);
  const { colorScheme, setColorScheme } = useColorScheme();

  const refresh = useCallback(async () => {
    const [savedProfile, savedTasks, savedRules, savedLists] = await Promise.all([
      loadProfile(),
      loadTasks(),
      loadRules(),
      loadLists(),
    ]);
    const prof = savedProfile ?? DEFAULT_PROFILE;
    setProfile(prof);
    const list = savedTasks ?? [];
    setTasks(list);
    setRules(savedRules ?? []);
    setLists(savedLists ?? []);
    setHistory(await closeOutWeekIfNeeded(list, prof.startDay));
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoaded(true);
    })();
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  useEffect(() => {
    if (loaded) saveProfile(profile);
  }, [profile, loaded]);

  const summary = buildWeeklySummary(tasks, rules, history);
  const note = t(lang, summary.noteKey)
    .replace("{done}", String(summary.done))
    .replace("{total}", String(summary.total));

  const updateProfile = (patch: Partial<ProfileSettings>) =>
    setProfile((prev) => ({ ...prev, ...patch }));

  const setTheme = (theme: ThemeChoice) => {
    setColorScheme(theme);
    saveTheme(theme);
  };

  const downloadBackup = async () => {
    try {
      const data = { exportedAt: new Date().toISOString(), tasks, rules, lists, profile };
      const path = (FileSystem.cacheDirectory ?? "") + "weekwise-backup.json";
      await FileSystem.writeAsStringAsync(path, JSON.stringify(data, null, 2));
      await Sharing.shareAsync(path);
    } catch {
      Alert.alert(t(lang, "backup"), t(lang, "installNeeded"));
    }
  };

  const weekPdf = async () => {
    try {
      const sections = lists
        .map((l) => {
          const items = tasks.filter((x) => x.list === l.id);
          const lis = items
            .map((x) => `<li>${x.done ? "✓" : "○"} ${escapeHtml(x.title)}</li>`)
            .join("");
          return `<h2>${escapeHtml(listDisplayName(l, lang))}</h2><ul>${lis}</ul>`;
        })
        .join("");
      const html = `<html><body><h1>Weekwise — ${summary.done} of ${summary.total} done</h1>${sections}</body></html>`;
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri);
    } catch {
      Alert.alert(t(lang, "backup"), t(lang, "installNeeded"));
    }
  };

  const deleteAll = () => {
    Alert.alert(t(lang, "deleteAllTitle"), t(lang, "deleteAllWarning"), [
      { text: t(lang, "cancel"), style: "cancel" },
      {
        text: t(lang, "delete"),
        style: "destructive",
        onPress: async () => {
          await AsyncStorage.multiRemove([TASKS_KEY, LISTS_KEY, RULES_KEY, HISTORY_KEY, CURRENT_WEEK_KEY, PROFILE_KEY]);
          setTasks([]);
          setRules([]);
          setLists([]);
          setHistory([]);
          setProfile(DEFAULT_PROFILE);
        },
      },
    ]);
  };

  const chip = (selected: boolean, label: string, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={onPress}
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
        {label}
      </Text>
    </Pressable>
  );

  const summaryRow = (label: string, value: string) => (
    <View className="flex-row justify-between py-1">
      <Text className="text-base text-gray-500 dark:text-[#8FAE7A]">{label}</Text>
      <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{value}</Text>
    </View>
  );

  const detailInput = (label: string, value: string, onChange: (v: string) => void) => (
    <View className="mb-2">
      <Text className="text-sm text-gray-500 dark:text-[#8FAE7A] mb-1">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={t(lang, "notSet")}
        placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
        className="bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 h-12 text-base border border-[#8FAE7A] dark:border-[#3A5A40] text-[#2B2D42] dark:text-[#EDEDE9]"
      />
    </View>
  );

  return (
    <ScrollView
      className="flex-1 bg-[#EDEDE9] dark:bg-[#2B2D42] px-4 pt-12"
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      <Text className="text-2xl font-bold text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "profileTitle")}</Text>
      <Text className="text-gray-500 dark:text-[#8FAE7A] mb-4">{t(lang, "profileSubtitle")}</Text>

      <Text className="text-lg font-semibold mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">
        {t(lang, "weeklySummary")}
      </Text>
      <View className="bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-4">
        {summaryRow(t(lang, "summaryDone"), `${summary.done} of ${summary.total}`)}
        {summaryRow(t(lang, "summaryPriorities"), `${summary.prioritiesDone} of ${summary.prioritiesTotal}`)}
        {summaryRow(t(lang, "summaryBusiest"), summary.busiestDay ? dayShort(summary.busiestDay, lang) : t(lang, "none"))}
        {summaryRow(t(lang, "summaryLaziest"), summary.laziestDay ? dayShort(summary.laziestDay, lang) : t(lang, "none"))}
        {summaryRow(t(lang, "summaryPerfect"), summary.perfect ? t(lang, "yes") : t(lang, "no"))}
        {summaryRow(t(lang, "summaryRewards"), String(summary.rewardsEarned))}
        <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mt-2">{note}</Text>
      </View>

      <Text className="text-lg font-semibold mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">
        {t(lang, "yourDetails")}
      </Text>
      <View className="bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-4">
        {detailInput(t(lang, "fullName"), profile.fullName, (v) => updateProfile({ fullName: v }))}
        {detailInput(t(lang, "nickname"), profile.nickname, (v) => updateProfile({ nickname: v }))}
        {detailInput(t(lang, "birthday"), profile.birthday, (v) => updateProfile({ birthday: v }))}
      </View>

      <Text className="text-lg font-semibold mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">
        {t(lang, "settings")}
      </Text>
      <View className="bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-4">
        <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mb-2">{t(lang, "appearance")}</Text>
        <View className="flex-row gap-2 mb-3">
          {chip(colorScheme === "light", t(lang, "light"), () => setTheme("light"))}
          {chip(colorScheme === "dark", t(lang, "dark"), () => setTheme("dark"))}
        </View>
        <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mb-2">{t(lang, "language")}</Text>
        <View className="flex-row gap-2 mb-3">
          {LANGUAGES.map((l) => chip(lang === l.id, l.label, () => setLanguage(l.id)))}
        </View>
        <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mb-2">{t(lang, "weekStart")}</Text>
        <View className="flex-row gap-2">
          {chip(profile.startDay === "mon", t(lang, "monday"), () => updateProfile({ startDay: "mon" as StartDay }))}
          {chip(profile.startDay === "sun", t(lang, "sunday"), () => updateProfile({ startDay: "sun" as StartDay }))}
        </View>
      </View>

      <Text className="text-lg font-semibold mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">
        {t(lang, "notifications")}
      </Text>
      <View className="bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-4">
        <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mb-2">{t(lang, "remindersPerDay")}</Text>
        <View className="flex-row items-center gap-3 mb-3">
          <Pressable
            onPress={() => updateProfile({ notifCount: Math.max(0, profile.notifCount - 1) })}
            className="w-10 h-10 rounded-full border border-[#8FAE7A] dark:border-[#3A5A40] items-center justify-center"
          >
            <Text className="text-lg text-[#2B2D42] dark:text-[#EDEDE9]">−</Text>
          </Pressable>
          <Text className="text-lg text-[#2B2D42] dark:text-[#EDEDE9]">{profile.notifCount}</Text>
          <Pressable
            onPress={() => updateProfile({ notifCount: Math.min(5, profile.notifCount + 1) })}
            className="w-10 h-10 rounded-full border border-[#8FAE7A] dark:border-[#3A5A40] items-center justify-center"
          >
            <Text className="text-lg text-[#2B2D42] dark:text-[#EDEDE9]">+</Text>
          </Pressable>
        </View>
        <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mb-2">{t(lang, "reminderType")}</Text>
        <View className="flex-row gap-2 mb-2">
          {chip(profile.notifType === "random", t(lang, "random"), () => updateProfile({ notifType: "random" as NotifType }))}
          {chip(profile.notifType === "priority", t(lang, "priority"), () => updateProfile({ notifType: "priority" as NotifType }))}
        </View>
        <Text className="text-sm text-gray-500 dark:text-[#8FAE7A]">
          {profile.notifCount === 0
            ? t(lang, "remindersOff")
            : t(lang, "reminderPreview").replace("{n}", String(profile.notifCount))}
        </Text>
      </View>

      <Text className="text-lg font-semibold mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">
        {t(lang, "backup")}
      </Text>
      <View className="bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-4">
        <View className="flex-row items-center justify-between py-1">
          <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "googleDrive")}</Text>
          <Switch
            value={profile.backupGoogle}
            onValueChange={(v) => updateProfile({ backupGoogle: v })}
            trackColor={{ false: "#8FAE7A", true: "#0F3D2E" }}
            thumbColor="#EDEDE9"
            ios_backgroundColor="#8FAE7A"
          />
        </View>
        <View className="flex-row items-center justify-between py-1 mb-2">
          <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "icloud")}</Text>
          <Switch
            value={profile.backupIcloud}
            onValueChange={(v) => updateProfile({ backupIcloud: v })}
            trackColor={{ false: "#8FAE7A", true: "#0F3D2E" }}
            thumbColor="#EDEDE9"
            ios_backgroundColor="#8FAE7A"
          />
        </View>
        <Pressable
          onPress={downloadBackup}
          className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-3 items-center mb-2"
        >
          <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "downloadBackup")}</Text>
        </Pressable>
        <Pressable
          onPress={weekPdf}
          className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-3 items-center mb-2"
        >
          <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "weekPdf")}</Text>
        </Pressable>
        <Pressable
          onPress={deleteAll}
          className="rounded-full px-4 py-3 items-center border border-red-500"
        >
          <Text className="text-red-600 font-semibold">{t(lang, "deleteAll")}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
