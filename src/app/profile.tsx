import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Google from "expo-auth-session/providers/google";
import * as FileSystem from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Dimensions, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dayShort, getLanguage, LANGUAGES, localeFor, setLanguage, t, useLanguage } from "../i18n/strings";
import BirthdayCalendar from "../components/BirthdayCalendar";
import { AnimatedChevron, PopIcon, PressIcon } from "../components/AnimatedGlyph";
import { useToast } from "../components/Toast";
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
  type WeekendOption,
} from "../storage/settings";
import { loadTasks, TASKS_KEY } from "../storage/tasks";
import { closeOutWeekIfNeeded, CURRENT_WEEK_KEY, HISTORY_KEY, taskWeek, weekStartISO, type WeekResult } from "../storage/weekHistory";
import { ARCHIVE_KEY } from "../storage/weekArchive";
import { bestLeadUnit, leadTimeText, rescheduleReminders } from "../utils/notifications";
import { buildWeeklySummary } from "../utils/summary";
import { BACKUP_FILE_NAME, buildBackupData, getLastBackupAt, isBackupData, pickBackupFile, restoreBackupData, setLastBackupAt } from "../utils/backup";
import { downloadBackupFromDrive, getGoogleClientIds, uploadBackupToDrive } from "../utils/googleDrive";
import { buildWeekHtml, weekRangeText } from "../utils/weekPdf";
import type { ListDef, Rule, Task } from "../types";

// A dropdown select, same pattern as the Search modal's dropdowns in
// index.tsx: a button showing "Label: value" and a menu below it. When
// there is not enough space below the button for the menu (the dropdown
// is near the bottom of its section), the menu opens upward instead, so
// it stays inside the accordion.
function SettingsDropdown({
  label,
  valueLabel,
  open,
  onToggle,
  options,
  selectedId,
  onSelect,
}: {
  label: string;
  valueLabel: string;
  open: boolean;
  onToggle: () => void;
  options: { id: string; label: string }[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const anchorRef = useRef<View | null>(null);
  const [openUp, setOpenUp] = useState(false);

  // When the menu opens, measure the button's position on screen. If the
  // menu (one ~50px row per option) would not fit below the button, open
  // it upward instead.
  useEffect(() => {
    if (!open) {
      setOpenUp(false);
      return;
    }
    anchorRef.current?.measure((_x, _y, _w, height, _pageX, pageY) => {
      const menuHeight = options.length * 50;
      const spaceBelow = Dimensions.get("window").height - (pageY + height);
      setOpenUp(spaceBelow < menuHeight + 8);
    });
  }, [open, options.length]);

  return (
    <View ref={anchorRef} className="relative">
      <Pressable
        onPress={onToggle}
        className="flex-row items-center bg-white dark:bg-[#386641] border border-[#A7C957] dark:border-[#6A994E] rounded-2xl px-4 h-12"
      >
        <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2E8CF]" numberOfLines={1}>
          {label}: {valueLabel}
        </Text>
        <AnimatedChevron open={open} size={16} color="#386641" darkColor="#A7C957" />
      </Pressable>
      {open ? (
        <View
          className={`absolute left-0 right-0 z-50 shadow-lg bg-white dark:bg-[#386641] border border-[#A7C957] dark:border-[#6A994E] rounded-2xl overflow-hidden ${
            openUp ? "bottom-full mb-2" : "top-full mt-2"
          }`}
        >
          {options.map((option, i) => {
            const isSelected = option.id === selectedId;
            return (
              <Pressable
                key={option.id}
                onPress={() => onSelect(option.id)}
                className={`flex-row items-center px-4 py-3 ${
                  i < options.length - 1 ? "border-b border-gray-100 dark:border-[#6A994E]" : ""
                }`}
              >
                <View
                  className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
                    isSelected
                      ? "bg-[#386641] border-[#386641] dark:bg-[#A7C957] dark:border-[#A7C957]"
                      : "border-[#A7C957]"
                  }`}
                >
                  {isSelected ? (
                    <PopIcon name="check" popKey={isSelected} size={12} color="#FFFFFF" darkColor="#1B2A1D" />
                  ) : null}
                </View>
                <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export default function ProfileScreen() {
  const lang = useLanguage();
  const [profile, setProfile] = useState<ProfileSettings>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [lists, setLists] = useState<ListDef[]>([]);
  const [history, setHistory] = useState<WeekResult[]>([]);
  // Only one Profile section is open at a time. Weekly summary is open
  // by default. Tapping a closed section opens it and closes the other
  // one; tapping the open section closes it, so none are open.
  const [openSection, setOpenSection] = useState<string | null>("summary");
  const toggleSection = (key: string) =>
    setOpenSection((prev) => (prev === key ? null : key));
  // A closed section's header is faded to 50% opacity; the open one is full.
  const sectionHeaderClass = (key: string) =>
    `bg-white dark:bg-[#386641] dark:border dark:border-[#6A994E] rounded-2xl px-4 py-3 mb-2 flex-row items-center justify-between ${
      openSection === key ? "" : "opacity-50"
    }`;
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [drivePending, setDrivePending] = useState<"upload" | "restore" | null>(null);
  const [lastBackupAt, setLastBackupAtState] = useState<string | null>(null);
  const [birthdaySheetOpen, setBirthdaySheetOpen] = useState(false);
  // Which Settings dropdown menu is open (only one at a time).
  const [settingsMenu, setSettingsMenu] = useState<string | null>(null);
  // Meeting reminder option: the 5/10 min chips, or Custom with a number
  // + unit. Kept in sync with the stored minutes in refresh().
  const [meetingOption, setMeetingOption] = useState<"5" | "10" | "custom">("10");
  const [customAmount, setCustomAmount] = useState("10");
  const [customUnit, setCustomUnit] = useState<"minutes" | "hours" | "days">("minutes");

  const clientIds = getGoogleClientIds();
  // useAuthRequest throws when the platform client ID is undefined, so give
  // it a placeholder until the real OAuth IDs are in app.json. The Back up /
  // Restore buttons already refuse to sign in while clientIds is null, so
  // this placeholder is never used for a real sign-in.
  const [, driveResponse, promptDriveSignIn] = Google.useAuthRequest({
    clientId: clientIds?.web ?? "not-configured",
    iosClientId: clientIds?.ios ?? "not-configured",
    androidClientId: clientIds?.android ?? "not-configured",
    scopes: ["https://www.googleapis.com/auth/drive.file"],
  });
  const { colorScheme, setColorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();

  const refresh = useCallback(async () => {
    const [savedProfile, savedTasks, savedRules, savedLists] = await Promise.all([
      loadProfile(),
      loadTasks(),
      loadRules(),
      loadLists(),
    ]);
    // Merge over the defaults so profiles saved before a setting existed
    // (e.g. weekend) still get a value instead of undefined.
    const prof = { ...DEFAULT_PROFILE, ...(savedProfile ?? {}) };
    setProfile(prof);
    // Keep the meeting-reminder option in step with the stored minutes:
    // 5 or 10 selects that chip, anything else selects Custom and shows
    // the value in its best unit (120 → 2 Hours, 1440 → 1 Day).
    const mins = prof.meetingMinutesBefore ?? 10;
    setMeetingOption(mins === 5 ? "5" : mins === 10 ? "10" : "custom");
    const best = bestLeadUnit(mins);
    setCustomAmount(String(best.value));
    setCustomUnit(best.unit);
    const list = savedTasks ?? [];
    setRules(savedRules ?? []);
    setLists(savedLists ?? []);
    setHistory(await closeOutWeekIfNeeded(list, prof.startDay));
    // A rollover may have replaced the stored list, so reload it fresh.
    // The summary, PDF and reminders below only ever use this week's tasks.
    const fresh = (await loadTasks()) ?? [];
    const thisStart = weekStartISO(new Date(), prof.startDay);
    setTasks(fresh.filter((t) => taskWeek(t, thisStart) === thisStart));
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

  // Toasts for profile changes: the save effect below diffs the new
  // profile against the previous one, so a change to the personal details
  // shows "Profile updated" and any other change shows "Settings saved"
  // — once, after the user stops changing things for a moment, instead of
  // once per keystroke. Appearance and language don't live in the profile
  // state, so their pickers call scheduleSettingsToast() directly.
  const prevProfileRef = useRef<ProfileSettings | null>(null);
  const detailsToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settingsToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleSettingsToast = useCallback(() => {
    if (settingsToastTimer.current) clearTimeout(settingsToastTimer.current);
    settingsToastTimer.current = setTimeout(
      () => showToast(t(getLanguage(), "settingsSaved"), "success"),
      900
    );
  }, [showToast]);

  useEffect(() => {
    if (!loaded) return;
    const prev = prevProfileRef.current;
    prevProfileRef.current = profile;
    // A failed save is reported with an error toast.
    saveProfile(profile).then((ok) => {
      if (!ok) showToast(t(getLanguage(), "saveFailed"), "error");
    });
    rescheduleReminders(tasks, profile, lang);
    if (!prev) return; // First run after load: just record the baseline.
    const detailsChanged =
      prev.fullName !== profile.fullName ||
      prev.nickname !== profile.nickname ||
      prev.birthday !== profile.birthday;
    const sameDays = (a?: number[], b?: number[]) =>
      (a ?? []).length === (b ?? []).length && (a ?? []).every((d, i) => d === (b ?? [])[i]);
    const settingsChanged =
      prev.startDay !== profile.startDay ||
      prev.weekend !== profile.weekend ||
      !sameDays(prev.weekendCustomDays, profile.weekendCustomDays) ||
      prev.notifCount !== profile.notifCount ||
      prev.notifType !== profile.notifType ||
      prev.meetingReminders !== profile.meetingReminders ||
      prev.meetingMinutesBefore !== profile.meetingMinutesBefore ||
      prev.backupGoogle !== profile.backupGoogle ||
      prev.backupIcloud !== profile.backupIcloud;
    if (detailsChanged) {
      if (detailsToastTimer.current) clearTimeout(detailsToastTimer.current);
      detailsToastTimer.current = setTimeout(
        () => showToast(t(getLanguage(), "profileUpdated"), "success"),
        1200
      );
    } else if (settingsChanged) {
      scheduleSettingsToast();
    }
  }, [profile, loaded, tasks, lang, showToast, scheduleSettingsToast]);

  useEffect(
    () => () => {
      if (detailsToastTimer.current) clearTimeout(detailsToastTimer.current);
      if (settingsToastTimer.current) clearTimeout(settingsToastTimer.current);
    },
    []
  );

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
    } else if (driveResponse?.type === "error") {
      setDrivePending(null);
      showToast(t(lang, "driveSignInFailed"), "error");
    } else if (driveResponse?.type === "dismiss") {
      setDrivePending(null);
    }
  }, [driveResponse, drivePending]);

  const summary = buildWeeklySummary(tasks, rules, history);
  const note = t(lang, summary.noteKey)
    .replace("{done}", String(summary.done))
    .replace("{total}", String(summary.total));

  const updateProfile = (patch: Partial<ProfileSettings>) =>
    setProfile((prev) => ({ ...prev, ...patch }));

  // Custom meeting lead time: the number must be a positive whole number
  // (at least 1); empty or invalid input is not saved.
  const saveCustomLead = (amount: string, unit: "minutes" | "hours" | "days") => {
    if (!/^\d+$/.test(amount.trim())) return;
    const n = parseInt(amount.trim(), 10);
    if (n < 1) return;
    const mult = unit === "days" ? 1440 : unit === "hours" ? 60 : 1;
    updateProfile({ meetingMinutesBefore: n * mult });
  };

  const handleCustomAmount = (text: string) => {
    setCustomAmount(text);
    saveCustomLead(text, customUnit);
  };

  const handleCustomUnit = (unit: "minutes" | "hours" | "days") => {
    setCustomUnit(unit);
    saveCustomLead(customAmount, unit);
  };

  // Birthday shown on the button as a short local date, or the raw stored
  // text when it is not a YYYY-MM-DD date.
  const birthdayLabel = (() => {
    if (!profile.birthday) return t(lang, "selectBirthday");
    const parts = profile.birthday.split("-").map((x) => parseInt(x, 10));
    if (parts.length === 3 && parts.every((x) => !Number.isNaN(x))) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return d.toLocaleDateString(localeFor(lang), { day: "numeric", month: "short", year: "numeric" });
    }
    return profile.birthday;
  })();

  const weekendLabel = (value: WeekendOption) =>
    value === "fri-sat"
      ? t(lang, "weekendFriSat")
      : value === "fri"
        ? t(lang, "weekendFriOnly")
        : value === "custom"
          ? t(lang, "custom")
          : t(lang, "weekendSatSun");

  // Day toggles for a custom weekend, Mon–Sun, as JS getDay() numbers
  // (0 = Sunday .. 6 = Saturday).
  const WEEK_DAYS: { day: number; key: "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun" }[] = [
    { day: 1, key: "mon" },
    { day: 2, key: "tue" },
    { day: 3, key: "wed" },
    { day: 4, key: "thu" },
    { day: 5, key: "fri" },
    { day: 6, key: "sat" },
    { day: 0, key: "sun" },
  ];

  // Toggle a day in the custom weekend. At least one day must stay
  // selected, so the last selected day cannot be deselected.
  const toggleWeekendDay = (day: number) => {
    const days = profile.weekendCustomDays ?? [6, 0];
    if (days.includes(day)) {
      if (days.length <= 1) return;
      updateProfile({ weekendCustomDays: days.filter((d) => d !== day) });
    } else {
      updateProfile({ weekendCustomDays: [...days, day] });
    }
  };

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
      showToast(t(lang, "backupDone"), "success");
    } catch {
      showToast(t(lang, "backupFailed"), "error");
    }
  };

  const runDriveUpload = async (token: string) => {
    try {
      const data = await buildBackupData();
      await uploadBackupToDrive(token, JSON.stringify(data, null, 2));
      const now = new Date().toISOString();
      await setLastBackupAt(now);
      setLastBackupAtState(now);
      showToast(t(lang, "backupDone"), "success");
    } catch {
      showToast(t(lang, "backupFailed"), "error");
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
        showToast(t(lang, "restoreFailed"), "error");
        return;
      }
      await restoreBackupData(data);
      await refresh();
      showToast(t(lang, "restoreDone"), "success");
    } catch {
      showToast(t(lang, "restoreFailed"), "error");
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
      showToast(t(lang, "restoreFailed"), "error");
      return;
    }
    await restoreBackupData(picked.data);
    await refresh();
    showToast(t(lang, "restoreDone"), "success");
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
      showToast(t(lang, "pdfSaved"), "success");
    } catch {
      showToast(t(lang, "pdfFailed"), "error");
    }
  };

  const weekPrint = async () => {
    try {
      await Print.printAsync({ html: weekHtml() });
      showToast(t(lang, "printed"), "success");
    } catch {
      showToast(t(lang, "printFailed"), "error");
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
          ? "bg-[#386641] dark:bg-[#A7C957] border-[#386641] dark:border-[#A7C957]"
          : "bg-white dark:bg-[#386641] border-[#A7C957] dark:border-[#6A994E]"
      }`}
    >
      <Text
        className={`font-semibold ${
          selected ? "text-white dark:text-[#1B2A1D]" : "text-[#1B2A1D] dark:text-[#F2E8CF]"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );


  const summaryRow = (label: string, value: string) => (
    <View className="flex-row justify-between py-1">
      <Text className="text-base text-gray-500 dark:text-[#A7C957]">{label}</Text>
      <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{value}</Text>
    </View>
  );

  const detailInput = (label: string, value: string, onChange: (v: string) => void) => (
    <View className="mb-2">
      <Text className="text-sm text-gray-500 dark:text-[#A7C957] mb-1">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={t(lang, "notSet")}
        placeholderTextColor={colorScheme === "dark" ? "#A7C957" : "#6A994E"}
        className="bg-white dark:bg-[#386641] rounded-2xl px-4 h-12 text-base border border-[#A7C957] dark:border-[#6A994E] text-[#1B2A1D] dark:text-[#F2E8CF]"
      />
    </View>
  );

  return (
    <View
      className="flex-1 bg-[#F2E8CF] dark:bg-[#1B2A1D]"
      style={{ paddingTop: Math.max(48, insets.top + 12) }}
    >
      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: 100 }}
        removeClippedSubviews
      >
      <Text className="text-2xl font-bold text-[#1B2A1D] dark:text-[#F2E8CF]">{t(lang, "profileTitle")}</Text>
      <Text className="text-gray-500 dark:text-[#A7C957] mb-4">{t(lang, "profileSubtitle")}</Text>

      <Pressable
        onPress={() => toggleSection("summary")}
        className={sectionHeaderClass("summary")}
      >
        <Text className="text-lg font-semibold text-[#1B2A1D] dark:text-[#F2E8CF]">
          {t(lang, "weeklySummary")}
        </Text>
        <AnimatedChevron
          open={openSection === "summary"}
          name="chevronRight"
          degrees={90}
          size={18}
          color="#386641"
          darkColor="#A7C957"
        />
      </Pressable>
      {openSection === "summary" ? (
      <View className="bg-white dark:bg-[#386641] dark:border dark:border-[#6A994E] rounded-2xl px-4 py-3 mb-4">
        <Text className="text-base font-semibold text-[#1B2A1D] dark:text-[#F2E8CF] mb-2">{t(lang, "atAGlance")}</Text>
        {summaryRow(t(lang, "summaryDone"), `${summary.done} of ${summary.total}`)}
        {summaryRow(t(lang, "summaryPriorities"), `${summary.prioritiesDone} of ${summary.prioritiesTotal}`)}
        {summaryRow(t(lang, "summaryBusiest"), summary.busiestDay ? dayShort(summary.busiestDay, lang) : t(lang, "none"))}
        {summaryRow(t(lang, "summaryLaziest"), summary.laziestDay ? dayShort(summary.laziestDay, lang) : t(lang, "none"))}
        {summaryRow(t(lang, "summaryPerfect"), summary.perfect ? t(lang, "yes") : t(lang, "no"))}
        {summaryRow(t(lang, "summaryRewards"), String(summary.rewardsEarned))}
        <Text className="text-base font-semibold text-[#1B2A1D] dark:text-[#F2E8CF] mt-3">{t(lang, "feedback")}</Text>
        <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF] mt-1">{note}</Text>
      </View>
      ) : null}


      <Pressable
        onPress={() => toggleSection("personal")}
        className={sectionHeaderClass("personal")}
      >
        <Text className="text-lg font-semibold text-[#1B2A1D] dark:text-[#F2E8CF]">
          {t(lang, "yourDetails")}
        </Text>
        <AnimatedChevron
          open={openSection === "personal"}
          name="chevronRight"
          degrees={90}
          size={18}
          color="#386641"
          darkColor="#A7C957"
        />
      </Pressable>
      {openSection === "personal" ? (
      <View className="bg-white dark:bg-[#386641] dark:border dark:border-[#6A994E] rounded-2xl px-4 py-3 mb-4">
        {detailInput(t(lang, "fullName"), profile.fullName, (v) => updateProfile({ fullName: v }))}
        {detailInput(t(lang, "nickname"), profile.nickname, (v) => updateProfile({ nickname: v }))}
        <View className="mb-2">
          <Text className="text-sm text-gray-500 dark:text-[#A7C957] mb-1">{t(lang, "birthday")}</Text>
          <Pressable
            onPress={() => setBirthdaySheetOpen(true)}
            className="bg-white dark:bg-[#386641] rounded-2xl px-4 h-12 justify-center border border-[#A7C957] dark:border-[#6A994E]"
          >
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{birthdayLabel}</Text>
          </Pressable>
        </View>
      </View>
      ) : null}

      <Pressable
        onPress={() => toggleSection("settings")}
        className={sectionHeaderClass("settings")}
      >
        <Text className="text-lg font-semibold text-[#1B2A1D] dark:text-[#F2E8CF]">
          {t(lang, "settings")}
        </Text>
        <AnimatedChevron
          open={openSection === "settings"}
          name="chevronRight"
          degrees={90}
          size={18}
          color="#386641"
          darkColor="#A7C957"
        />
      </Pressable>
      {openSection === "settings" ? (
      <View className="bg-white dark:bg-[#386641] dark:border dark:border-[#6A994E] rounded-2xl px-4 py-3 mb-4">
        <View className="mb-3">
          <SettingsDropdown
            label={t(lang, "appearance")}
            valueLabel={colorScheme === "light" ? t(lang, "light") : t(lang, "dark")}
            open={settingsMenu === "appearance"}
            onToggle={() => setSettingsMenu(settingsMenu === "appearance" ? null : "appearance")}
            options={[
              { id: "light", label: t(lang, "light") },
              { id: "dark", label: t(lang, "dark") },
            ]}
            selectedId={colorScheme ?? "light"}
            onSelect={(id) => {
              setTheme(id as ThemeChoice);
              setSettingsMenu(null);
              scheduleSettingsToast();
            }}
          />
        </View>
        <View className="mb-3">
          <SettingsDropdown
            label={t(lang, "language")}
            valueLabel={LANGUAGES.find((l) => l.id === lang)?.label ?? lang}
            open={settingsMenu === "language"}
            onToggle={() => setSettingsMenu(settingsMenu === "language" ? null : "language")}
            options={LANGUAGES.map((l) => ({ id: l.id, label: l.label }))}
            selectedId={lang}
            onSelect={(id) => {
              setLanguage(id as (typeof LANGUAGES)[number]["id"]);
              setSettingsMenu(null);
              scheduleSettingsToast();
            }}
          />
        </View>
        <View className="mb-3">
          <SettingsDropdown
            label={t(lang, "weekStart")}
            valueLabel={
              profile.startDay === "mon"
                ? t(lang, "monday")
                : profile.startDay === "sun"
                  ? t(lang, "sunday")
                  : t(lang, "saturday")
            }
            open={settingsMenu === "weekStart"}
            onToggle={() => setSettingsMenu(settingsMenu === "weekStart" ? null : "weekStart")}
            options={[
              { id: "mon", label: t(lang, "monday") },
              { id: "sun", label: t(lang, "sunday") },
              { id: "sat", label: t(lang, "saturday") },
            ]}
            selectedId={profile.startDay}
            onSelect={(id) => {
              updateProfile({ startDay: id as StartDay });
              setSettingsMenu(null);
            }}
          />
        </View>
        <View className="mb-3">
          <SettingsDropdown
            label={t(lang, "weekend")}
            valueLabel={weekendLabel(profile.weekend ?? "sat-sun")}
            open={settingsMenu === "weekend"}
            onToggle={() => setSettingsMenu(settingsMenu === "weekend" ? null : "weekend")}
            options={[
              { id: "sat-sun", label: t(lang, "weekendSatSun") },
              { id: "fri-sat", label: t(lang, "weekendFriSat") },
              { id: "fri", label: t(lang, "weekendFriOnly") },
              { id: "custom", label: t(lang, "custom") },
            ]}
            selectedId={profile.weekend ?? "sat-sun"}
            onSelect={(id) => {
              if (id === "custom") {
                updateProfile({ weekend: "custom", weekendCustomDays: profile.weekendCustomDays ?? [6, 0] });
              } else {
                updateProfile({ weekend: id as WeekendOption });
              }
              setSettingsMenu(null);
            }}
          />
          {profile.weekend === "custom" ? (
            <View className="flex-row flex-wrap gap-2 mt-3">
              {WEEK_DAYS.map(({ day, key }) => {
                const selected = (profile.weekendCustomDays ?? [6, 0]).includes(day);
                return (
                  <Pressable
                    key={day}
                    onPress={() => toggleWeekendDay(day)}
                    className={`rounded-full px-3 py-2 border ${
                      selected
                        ? "bg-[#386641] dark:bg-[#A7C957] border-[#386641] dark:border-[#A7C957]"
                        : "bg-white dark:bg-[#386641] border-[#A7C957] dark:border-[#6A994E]"
                    }`}
                  >
                    <Text
                      className={`font-semibold ${
                        selected ? "text-white dark:text-[#1B2A1D]" : "text-[#1B2A1D] dark:text-[#F2E8CF]"
                      }`}
                    >
                      {t(lang, key)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </View>
      ) : null}

      <Pressable
        onPress={() => toggleSection("notifications")}
        className={sectionHeaderClass("notifications")}
      >
        <Text className="text-lg font-semibold text-[#1B2A1D] dark:text-[#F2E8CF]">
          {t(lang, "notifications")}
        </Text>
        <AnimatedChevron
          open={openSection === "notifications"}
          name="chevronRight"
          degrees={90}
          size={18}
          color="#386641"
          darkColor="#A7C957"
        />
      </Pressable>
      {openSection === "notifications" ? (
      <View className="bg-white dark:bg-[#386641] dark:border dark:border-[#6A994E] rounded-2xl px-4 py-3 mb-4">
        <Text className="text-base font-semibold text-[#1B2A1D] dark:text-[#F2E8CF] mb-2">
          {t(lang, "taskReminders")}
        </Text>
        <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF] mb-2">{t(lang, "remindersPerDay")}</Text>
        <View className="flex-row items-center gap-3 mb-3">
          <PressIcon
            name="minus"
            onPress={() => updateProfile({ notifCount: Math.max(0, profile.notifCount - 1) })}
            size={18}
            color="#1B2A1D"
            darkColor="#F2E8CF"
            pressableClassName="w-10 h-10 rounded-full border border-[#A7C957] dark:border-[#6A994E] items-center justify-center"
          />
          <Text className="text-lg text-[#1B2A1D] dark:text-[#F2E8CF]">{profile.notifCount}</Text>
          <PressIcon
            name="plus"
            onPress={() => updateProfile({ notifCount: Math.min(5, profile.notifCount + 1) })}
            size={18}
            color="#1B2A1D"
            darkColor="#F2E8CF"
            pressableClassName="w-10 h-10 rounded-full border border-[#A7C957] dark:border-[#6A994E] items-center justify-center"
          />
        </View>
        <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF] mb-2">{t(lang, "reminderType")}</Text>
        <View className="flex-row gap-2 mb-2">
          {chip(profile.notifType === "random", t(lang, "random"), () => updateProfile({ notifType: "random" as NotifType }))}
          {chip(profile.notifType === "priority", t(lang, "priority"), () => updateProfile({ notifType: "priority" as NotifType }))}
        </View>
        <Text className="text-sm text-gray-500 dark:text-[#A7C957]">
          {profile.notifCount === 0
            ? t(lang, "remindersOff")
            : t(lang, "reminderPreview").replace("{n}", String(profile.notifCount))}
        </Text>

        <View className="border-t border-[#A7C957] dark:border-[#6A994E] my-3" />

        <Text className="text-base font-semibold text-[#1B2A1D] dark:text-[#F2E8CF] mb-2">
          {t(lang, "meetingReminders")}
        </Text>
        <View className="flex-row items-center justify-between py-1 mb-2">
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{t(lang, "meetingReminders")}</Text>
          <Switch
            value={profile.meetingReminders}
            onValueChange={(v) => updateProfile({ meetingReminders: v })}
            trackColor={{ false: "#A7C957", true: "#386641" }}
            thumbColor="#F2E8CF"
            ios_backgroundColor="#A7C957"
          />
        </View>
        {profile.meetingReminders ? (
          <>
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF] mb-2">{t(lang, "minutesBefore")}</Text>
            <View className="flex-row gap-2 mb-2">
              {chip(meetingOption === "5", t(lang, "min5"), () => {
                setMeetingOption("5");
                updateProfile({ meetingMinutesBefore: 5 });
              })}
              {chip(meetingOption === "10", t(lang, "min10"), () => {
                setMeetingOption("10");
                updateProfile({ meetingMinutesBefore: 10 });
              })}
              {chip(meetingOption === "custom", t(lang, "custom"), () => {
                setMeetingOption("custom");
                const best = bestLeadUnit(profile.meetingMinutesBefore);
                setCustomAmount(String(best.value));
                setCustomUnit(best.unit);
              })}
            </View>
            {meetingOption === "custom" ? (
              <View className="mb-2">
                <TextInput
                  value={customAmount}
                  onChangeText={handleCustomAmount}
                  keyboardType="number-pad"
                  placeholder={t(lang, "customLeadPlaceholder")}
                  placeholderTextColor={colorScheme === "dark" ? "#A7C957" : "#6A994E"}
                  className="bg-white dark:bg-[#386641] rounded-2xl px-4 h-12 text-base border border-[#A7C957] dark:border-[#6A994E] text-[#1B2A1D] dark:text-[#F2E8CF]"
                />
                <View className="flex-row gap-2 mt-2">
                  {chip(customUnit === "minutes", t(lang, "minutes"), () => handleCustomUnit("minutes"))}
                  {chip(customUnit === "hours", t(lang, "hours"), () => handleCustomUnit("hours"))}
                  {chip(customUnit === "days", t(lang, "days"), () => handleCustomUnit("days"))}
                </View>
              </View>
            ) : null}
            <Text className="text-sm text-gray-500 dark:text-[#A7C957]">
              {t(lang, "meetingRemindersOn").replace("{duration}", leadTimeText(profile.meetingMinutesBefore, lang))}
            </Text>
          </>
        ) : (
          <Text className="text-sm text-gray-500 dark:text-[#A7C957]">{t(lang, "meetingRemindersOff")}</Text>
        )}
      </View>
      ) : null}

      <Pressable
        onPress={() => toggleSection("backup")}
        className={sectionHeaderClass("backup")}
      >
        <Text className="text-lg font-semibold text-[#1B2A1D] dark:text-[#F2E8CF]">
          {t(lang, "backup")}
        </Text>
        <AnimatedChevron
          open={openSection === "backup"}
          name="chevronRight"
          degrees={90}
          size={18}
          color="#386641"
          darkColor="#A7C957"
        />
      </Pressable>
      {openSection === "backup" ? (
      <View className="bg-white dark:bg-[#386641] dark:border dark:border-[#6A994E] rounded-2xl px-4 py-3 mb-4">
        <View className="flex-row items-center justify-between py-1">
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{t(lang, "googleDrive")}</Text>
          <Switch
            value={profile.backupGoogle}
            onValueChange={(v) => updateProfile({ backupGoogle: v })}
            trackColor={{ false: "#A7C957", true: "#386641" }}
            thumbColor="#F2E8CF"
            ios_backgroundColor="#A7C957"
          />
        </View>
        {profile.backupGoogle ? (
          <>
            <Pressable
              onPress={backupToDrive}
              className="bg-[#386641] dark:bg-[#A7C957] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "backupToDrive")}</Text>
            </Pressable>
            <Pressable
              onPress={restoreFromDrive}
              className="bg-[#386641] dark:bg-[#A7C957] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "restoreFromDrive")}</Text>
            </Pressable>
            {lastBackupAt ? (
              <Text className="text-sm text-gray-500 dark:text-[#A7C957] mb-2">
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
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{t(lang, "icloud")}</Text>
          <Switch
            value={profile.backupIcloud}
            onValueChange={(v) => updateProfile({ backupIcloud: v })}
            trackColor={{ false: "#A7C957", true: "#386641" }}
            thumbColor="#F2E8CF"
            ios_backgroundColor="#A7C957"
          />
        </View>
        {profile.backupIcloud ? (
          <>
            <Pressable
              onPress={restoreFromFile}
              className="bg-[#386641] dark:bg-[#A7C957] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "restoreFromFile")}</Text>
            </Pressable>
            <Text className="text-sm text-gray-500 dark:text-[#A7C957] mb-2">{t(lang, "icloudHint")}</Text>
          </>
        ) : null}
        <Pressable
          onPress={downloadBackup}
          className="bg-[#386641] dark:bg-[#A7C957] rounded-full px-4 py-3 items-center mb-2"
        >
          <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "downloadBackup")}</Text>
        </Pressable>
        <Pressable
          onPress={weekPdf}
          className="bg-[#386641] dark:bg-[#A7C957] rounded-full px-4 py-3 items-center mb-2"
        >
          <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "weekPdf")}</Text>
        </Pressable>
        <Pressable
          onPress={weekPrint}
          className="bg-[#386641] dark:bg-[#A7C957] rounded-full px-4 py-3 items-center mb-2"
        >
          <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "printWeek")}</Text>
        </Pressable>
        <Pressable
          onPress={deleteAll}
          className="rounded-full px-4 py-3 items-center border border-red-500"
        >
          <Text className="text-red-600 font-semibold">{t(lang, "deleteAll")}</Text>
        </Pressable>
      </View>
      ) : null}
      <BirthdayCalendar
        visible={birthdaySheetOpen}
        selected={profile.birthday}
        lang={lang}
        onClose={() => setBirthdaySheetOpen(false)}
        onSelect={(iso) => {
          updateProfile({ birthday: iso });
          setBirthdaySheetOpen(false);
        }}
      />
      </ScrollView>
    </View>
  );
}
