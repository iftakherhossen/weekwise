import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Google from "expo-auth-session/providers/google";
import * as FileSystem from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { dayShort, LANGUAGES, listDisplayName, localeFor, setLanguage, t, useLanguage } from "../i18n/strings";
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
import { ARCHIVE_KEY, loadWeekArchive, type ArchivedWeek } from "../storage/weekArchive";
import { rescheduleReminders } from "../utils/notifications";
import { buildWeeklySummary } from "../utils/summary";
import { BACKUP_FILE_NAME, buildBackupData, getLastBackupAt, isBackupData, pickBackupFile, restoreBackupData, setLastBackupAt } from "../utils/backup";
import { downloadBackupFromDrive, getGoogleClientIds, uploadBackupToDrive } from "../utils/googleDrive";
import { formatWeekRange } from "../utils/weekPdf";
import { buildWeekHtml, weekRangeText } from "../utils/weekPdf";
import type { ListDef, Rule, Task } from "../types";

export default function ProfileScreen() {
  const lang = useLanguage();
  const [profile, setProfile] = useState<ProfileSettings>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [lists, setLists] = useState<ListDef[]>([]);
  const [history, setHistory] = useState<WeekResult[]>([]);
  const [archive, setArchive] = useState<ArchivedWeek[]>([]);
  const [openWeek, setOpenWeek] = useState<string | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [drivePending, setDrivePending] = useState<"upload" | "restore" | null>(null);
  const [lastBackupAt, setLastBackupAtState] = useState<string | null>(null);

  const clientIds = getGoogleClientIds();
  const [, driveResponse, promptDriveSignIn] = Google.useAuthRequest({
    clientId: clientIds?.web,
    iosClientId: clientIds?.ios,
    androidClientId: clientIds?.android,
    scopes: ["https://www.googleapis.com/auth/drive.file"],
  });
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
    setArchive(await loadWeekArchive());
    setLastBackupAtState(await getLastBackupAt());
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
    if (loaded) {
      saveProfile(profile);
      rescheduleReminders(tasks, profile, lang);
    }
  }, [profile, loaded, tasks, lang]);

  useEffect(() => {
    if (driveResponse?.type === "success") {
      const token = driveResponse.authentication?.accessToken ?? null;
      setDriveToken(token);
      if (token && drivePending === "upload") {
        setDrivePending(null);
        void runDriveUpload(token);
      } else if (token && drivePending === "restore") {
        setDrivePending(null);
        void runDriveRestore(token);
      }
    } else if (driveResponse?.type === "error" || driveResponse?.type === "dismiss") {
      setDrivePending(null);
    }
  }, [driveResponse, drivePending]);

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
      const data = await buildBackupData();
      const path = (FileSystem.cacheDirectory ?? "") + BACKUP_FILE_NAME;
      await FileSystem.writeAsStringAsync(path, JSON.stringify(data, null, 2));
      await Sharing.shareAsync(path);
    } catch {
      Alert.alert(t(lang, "backup"), t(lang, "installNeeded"));
    }
  };

  const runDriveUpload = async (token: string) => {
    try {
      const data = await buildBackupData();
      await uploadBackupToDrive(token, JSON.stringify(data, null, 2));
      const now = new Date().toISOString();
      await setLastBackupAt(now);
      setLastBackupAtState(now);
      Alert.alert(t(lang, "backup"), t(lang, "backupDone"));
    } catch {
      Alert.alert(t(lang, "backup"), t(lang, "backupFailed"));
    }
  };

  const runDriveRestore = async (token: string) => {
    try {
      const text = await downloadBackupFromDrive(token);
      if (!text) {
        Alert.alert(t(lang, "backup"), t(lang, "driveNoBackup"));
        return;
      }
      const data: unknown = JSON.parse(text);
      if (!isBackupData(data)) {
        Alert.alert(t(lang, "backup"), t(lang, "restoreFailed"));
        return;
      }
      await restoreBackupData(data);
      await refresh();
      Alert.alert(t(lang, "backup"), t(lang, "restoreDone"));
    } catch {
      Alert.alert(t(lang, "backup"), t(lang, "restoreFailed"));
    }
  };

  const backupToDrive = () => {
    if (!clientIds) {
      Alert.alert(t(lang, "backup"), t(lang, "driveNotSetup"));
      return;
    }
    if (driveToken) {
      void runDriveUpload(driveToken);
      return;
    }
    setDrivePending("upload");
    void promptDriveSignIn();
  };

  const restoreFromDrive = () => {
    if (!clientIds) {
      Alert.alert(t(lang, "backup"), t(lang, "driveNotSetup"));
      return;
    }
    if (driveToken) {
      void runDriveRestore(driveToken);
      return;
    }
    setDrivePending("restore");
    void promptDriveSignIn();
  };

  const restoreFromFile = async () => {
    const picked = await pickBackupFile();
    if (picked.status === "cancelled") return;
    if (picked.status === "invalid") {
      Alert.alert(t(lang, "backup"), t(lang, "restoreFailed"));
      return;
    }
    await restoreBackupData(picked.data);
    await refresh();
    Alert.alert(t(lang, "backup"), t(lang, "restoreDone"));
  };

  const weekHtml = () =>
    buildWeekHtml({
      tasks,
      lists,
      summary,
      note,
      weekRange: weekRangeText(profile.startDay, lang),
      lang,
    });

  const weekPdf = async () => {
    try {
      const { uri } = await Print.printToFileAsync({ html: weekHtml() });
      await Sharing.shareAsync(uri);
    } catch {
      Alert.alert(t(lang, "backup"), t(lang, "installNeeded"));
    }
  };

  const weekPrint = async () => {
    try {
      await Print.printAsync({ html: weekHtml() });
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
          await AsyncStorage.multiRemove([TASKS_KEY, LISTS_KEY, RULES_KEY, HISTORY_KEY, CURRENT_WEEK_KEY, PROFILE_KEY, ARCHIVE_KEY]);
          setTasks([]);
          setRules([]);
          setLists([]);
          setHistory([]);
          setArchive([]);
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
        {t(lang, "pastWeeks")}
      </Text>
      <View className="bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-4">
        <Text className="text-sm text-gray-500 dark:text-[#8FAE7A] mb-2">
          {t(lang, "pastWeeksSubtitle")}
        </Text>
        {archive.length === 0 ? (
          <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "noPastWeeks")}</Text>
        ) : (
          [...archive].reverse().map((week) => {
            const open = openWeek === week.weekStart;
            return (
              <View key={week.weekStart} className="border-t border-[#EDEDE9] dark:border-[#3A5A40] pt-2 mt-2">
                <Pressable onPress={() => setOpenWeek(open ? null : week.weekStart)}>
                  <View className="flex-row justify-between items-center">
                    <Text className="text-base font-semibold text-[#2B2D42] dark:text-[#EDEDE9]">
                      {formatWeekRange(week.weekStart, week.weekEnd, lang)}
                      {week.perfect ? " ✓" : ""}
                    </Text>
                    <Text className="text-base text-[#3A5A40] dark:text-[#8FAE7A]">
                      {t(lang, "ofDone").replace("{done}", String(week.done)).replace("{total}", String(week.total))}
                    </Text>
                  </View>
                  <Text className="text-sm text-gray-500 dark:text-[#8FAE7A]">
                    {open ? t(lang, "hideTasks") : t(lang, "showTasks")}
                  </Text>
                </Pressable>
                {open
                  ? lists.map((list) => {
                      const items = week.tasks.filter((x) => x.list === list.id);
                      if (items.length === 0) return null;
                      return (
                        <View key={list.id} className="mt-2">
                          <Text className="text-base font-semibold text-[#0F3D2E] dark:text-[#8FAE7A]">
                            {listDisplayName(list, lang)}
                          </Text>
                          {items.map((item) => (
                            <Text key={item.id} className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">
                              {item.done ? "✓ " : "○ "}
                              {item.title}
                              {item.note ? ` — ${item.note}` : ""}
                            </Text>
                          ))}
                        </View>
                      );
                    })
                  : null}
              </View>
            );
          })
        )}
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
        <Text className="text-base font-semibold text-[#2B2D42] dark:text-[#EDEDE9] mb-2">
          {t(lang, "taskReminders")}
        </Text>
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

        <View className="border-t border-[#8FAE7A] dark:border-[#3A5A40] my-3" />

        <Text className="text-base font-semibold text-[#2B2D42] dark:text-[#EDEDE9] mb-2">
          {t(lang, "meetingReminders")}
        </Text>
        <View className="flex-row items-center justify-between py-1 mb-2">
          <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "meetingReminders")}</Text>
          <Switch
            value={profile.meetingReminders}
            onValueChange={(v) => updateProfile({ meetingReminders: v })}
            trackColor={{ false: "#8FAE7A", true: "#0F3D2E" }}
            thumbColor="#EDEDE9"
            ios_backgroundColor="#8FAE7A"
          />
        </View>
        {profile.meetingReminders ? (
          <>
            <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9] mb-2">{t(lang, "minutesBefore")}</Text>
            <View className="flex-row gap-2 mb-2">
              {chip(profile.meetingMinutesBefore === 5, t(lang, "min5"), () => updateProfile({ meetingMinutesBefore: 5 }))}
              {chip(profile.meetingMinutesBefore === 10, t(lang, "min10"), () => updateProfile({ meetingMinutesBefore: 10 }))}
            </View>
            <Text className="text-sm text-gray-500 dark:text-[#8FAE7A]">
              {t(lang, "meetingRemindersOn").replace("{n}", String(profile.meetingMinutesBefore))}
            </Text>
          </>
        ) : (
          <Text className="text-sm text-gray-500 dark:text-[#8FAE7A]">{t(lang, "meetingRemindersOff")}</Text>
        )}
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
        {profile.backupGoogle ? (
          <>
            <Pressable
              onPress={backupToDrive}
              className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "backupToDrive")}</Text>
            </Pressable>
            <Pressable
              onPress={restoreFromDrive}
              className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "restoreFromDrive")}</Text>
            </Pressable>
            {lastBackupAt ? (
              <Text className="text-sm text-gray-500 dark:text-[#8FAE7A] mb-2">
                {t(lang, "lastBackup").replace(
                  "{date}",
                  new Date(lastBackupAt).toLocaleDateString(localeFor(lang), {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                )}
              </Text>
            ) : null}
          </>
        ) : null}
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
        {profile.backupIcloud ? (
          <>
            <Pressable
              onPress={restoreFromFile}
              className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "restoreFromFile")}</Text>
            </Pressable>
            <Text className="text-sm text-gray-500 dark:text-[#8FAE7A] mb-2">{t(lang, "icloudHint")}</Text>
          </>
        ) : null}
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
          onPress={weekPrint}
          className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-3 items-center mb-2"
        >
          <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "printWeek")}</Text>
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
