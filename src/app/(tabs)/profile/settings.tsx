import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Google from "expo-auth-session/providers/google";
// The legacy file-system API: the main "expo-file-system" entry in SDK 58
// only exports the new File/Directory classes, and its legacy function names
// throw at runtime — so the real legacy API is imported from "/legacy".
import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getLanguage, LANGUAGES, localeFor, setLanguage, t, useLanguage, type StringKey } from "../../../i18n/strings";
import BirthdayCalendar from "../../../components/BirthdayCalendar";
import BottomSheetModal from "../../../components/BottomSheetModal";
import CountryPicker from "../../../components/CountryPicker";
import { AnimatedChevron, PopIcon, PressIcon } from "../../../components/AnimatedGlyph";
import { useToast } from "../../../components/Toast";
import { countryName, weekInfoForCountry } from "../../../data/countries";
import { DEFAULT_LISTS, loadLists, LISTS_KEY, saveLists } from "../../../storage/lists";
import { DEFAULT_RULES, loadRules, RULES_KEY, saveRules } from "../../../storage/rules";
import {
  DEFAULT_PROFILE,
  LANGUAGE_KEY,
  loadProfile,
  loadTheme,
  PROFILE_KEY,
  saveProfile,
  saveTheme,
  THEME_KEY,
  type NotifType,
  type ProfileSettings,
  type StartDay,
  type ThemeChoice,
  type WeekendOption,
} from "../../../storage/settings";
import { loadTasks, TASKS_KEY } from "../../../storage/tasks";
import { CONGRATULATIONS_KEY } from "../../../storage/congratulations";
import { NOTIFICATIONS_KEY } from "../../../storage/notifications";
import { ARCHIVE_KEY, loadWeekArchive, type ArchivedWeek } from "../../../storage/weekArchive";
import {
  closeOutWeekIfNeeded,
  CURRENT_WEEK_KEY,
  HISTORY_KEY,
  isoWeekNumber,
  taskWeek,
  weekStartISO,
  type WeekResult,
} from "../../../storage/weekHistory";
import { BACKUP_FILE_NAME, buildBackupData, getLastBackupAt, importPastWeeks, isBackupData, LAST_BACKUP_KEY, pickBackupFile, restoreBackupData, setLastBackupAt } from "../../../utils/backup";
import { downloadBackupFromDrive, getGoogleClientIds, uploadBackupToDrive } from "../../../utils/googleDrive";
import { bestLeadUnit, cancelAllReminders, leadTimeText, rescheduleReminders } from "../../../utils/notifications";
import { TIMER_TONES, timerToneSource } from "../../../utils/timerTones";
import { useResponsive } from "../../../utils/responsive";
import { buildWeeklySummary } from "../../../utils/summary";
import { buildWeekHtml, formatWeekRange, weekRangeText } from "../../../utils/weekPdf";
import type { ListDef, Rule, Task } from "../../../types";

// A dropdown select, same pattern as the Search modal's dropdowns in
// index.tsx: a button showing "Label: value" and a menu below it. When
// there is not enough space below the button for the menu (the dropdown
// is near the bottom of its section), the menu opens upward instead, so
// it stays inside the card.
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
  // Live window height, so the up/down choice re-measures when the
  // screen changes size (rotate, fold/unfold) instead of a stale
  // one-time Dimensions.get.
  const { height: windowHeight } = useWindowDimensions();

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
      const spaceBelow = windowHeight - (pageY + height);
      setOpenUp(spaceBelow < menuHeight + 8);
    });
  }, [open, options.length, windowHeight]);

  return (
    <View ref={anchorRef} className="relative">
      <Pressable
        onPress={onToggle}
        className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
      >
        <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]" numberOfLines={1}>
          {label}: {valueLabel}
        </Text>
        <AnimatedChevron open={open} size={16} color="#386641" darkColor="#A8BFA5" />
      </Pressable>
      {open ? (
        <View
          className={`absolute left-0 right-0 z-50 shadow-lg bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl overflow-hidden ${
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
                  i < options.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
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
                <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export default function SettingsScreen() {
  const lang = useLanguage();
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileSettings>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [birthdaySheetOpen, setBirthdaySheetOpen] = useState(false);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  // Which tone picker sheet is open (timer sound / notification sound).
  const [toneSheetOpen, setToneSheetOpen] = useState(false);
  const [notifToneSheetOpen, setNotifToneSheetOpen] = useState(false);
  // Which Settings dropdown menu is open (only one at a time).
  const [settingsMenu, setSettingsMenu] = useState<string | null>(null);
  // The user's saved appearance choice (light/dark/automatic) — the
  // dropdown shows this, not the resolved scheme, so Automatic stays
  // selected while the phone is in dark mode. Automatic is the default
  // for a fresh install (nothing saved yet); a saved choice is never
  // overridden — refresh() replaces this only when a theme is stored.
  const [appearance, setAppearance] = useState<ThemeChoice>("automatic");
  // Meeting reminder option: the 5/10 min chips, or Custom with a number
  // + unit. Kept in sync with the stored minutes in refresh().
  const [meetingOption, setMeetingOption] = useState<"5" | "10" | "custom">("10");
  const [customAmount, setCustomAmount] = useState("10");
  const [customUnit, setCustomUnit] = useState<"minutes" | "hours" | "days">("minutes");
  // Backup (moved in from the old Backups page — now a card below): the
  // lists/rules/history/archive for the print week picker, the Drive
  // sign-in token and pending action, and the last-backup time.
  const [rules, setRules] = useState<Rule[]>([]);
  const [lists, setLists] = useState<ListDef[]>([]);
  const [history, setHistory] = useState<WeekResult[]>([]);
  const [archive, setArchive] = useState<ArchivedWeek[]>([]);
  const [weekPickerOpen, setWeekPickerOpen] = useState(false);
  const [pickedWeek, setPickedWeek] = useState<string>("current");
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [drivePending, setDrivePending] = useState<"upload" | "restore" | null>(null);
  const [lastBackupAt, setLastBackupAtState] = useState<string | null>(null);
  // Type-to-confirm sheet for the Danger Zone action ("Reset the App"):
  // whether the sheet is open, and what the user typed.
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  // After Reset the profile key is removed from storage, so the
  // profile save effect below must NOT save the (default) profile state
  // back — that would undo the removal and onboarding would never show
  // again. Set this before resetting the profile state; the effect
  // clears it and skips one save.
  const suppressProfileSaveRef = useRef(false);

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
  // Responsive sizing (breakpoints, content width, font sizes) that
  // re-renders when the window size changes (rotate, fold/unfold).
  const resp = useResponsive();
  const { showToast } = useToast();
  const scrollRef = useRef<ScrollView | null>(null);
  // expo-audio player for tone previews in the pickers (played once, not
  // looping; created dynamically like the timer sound in focus.tsx).
  const tonePreviewRef = useRef<{ pause: () => void; remove: () => void } | null>(null);

  const refresh = useCallback(async () => {
    const [savedProfile, savedTasks, savedRules, savedLists, savedTheme] = await Promise.all([
      loadProfile(),
      loadTasks(),
      loadRules(),
      loadLists(),
      loadTheme(),
    ]);
    // Merge over the defaults so profiles saved before a setting existed
    // (e.g. weekend, country) still get a value instead of undefined.
    const prof = { ...DEFAULT_PROFILE, ...(savedProfile ?? {}) };
    setProfile(prof);
    if (savedTheme) setAppearance(savedTheme);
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
    const fresh = (await loadTasks()) ?? [];
    const thisStart = weekStartISO(new Date(), prof.startDay);
    setTasks(fresh.filter((t) => taskWeek(t, thisStart) === thisStart));
    // Past weeks for the print week picker, and the last backup time.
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

  // Drive sign-in result (from the Backup card): a token continues the
  // pending Back up / Restore, an error or dismiss clears the pending one.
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveResponse, drivePending]);

  // Stop a tone preview, if one is playing.
  const stopTonePreview = useCallback(() => {
    const player = tonePreviewRef.current;
    tonePreviewRef.current = null;
    if (player) {
      try {
        player.pause();
      } catch {}
      try {
        player.remove();
      } catch {}
    }
  }, []);

  // Play a tone once (not looping) so the user hears it before picking it.
  // A failure is silent — the pick still works.
  const previewTone = useCallback(
    async (id: string) => {
      stopTonePreview();
      try {
        const { createAudioPlayer } = await import("expo-audio");
        const player = createAudioPlayer(timerToneSource(id));
        tonePreviewRef.current = player;
        player.play();
      } catch {
        // expo-audio not available — the pick still works.
      }
    },
    [stopTonePreview]
  );

  // Returning to the Settings page resets only the page's UI state — any
  // open dropdown or sheet is closed, any in-progress edit (the custom
  // meeting lead-time input) goes back to the saved value, and the page
  // scrolls back to the top, so it opens from the beginning. The SAVED
  // settings values are never touched by this.
  const resetUiState = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    setSettingsMenu(null);
    setBirthdaySheetOpen(false);
    setCountryPickerOpen(false);
    setWeekPickerOpen(false);
    setToneSheetOpen(false);
    setNotifToneSheetOpen(false);
    setConfirmResetOpen(false);
    setConfirmText("");
    stopTonePreview();
    const best = bestLeadUnit(profile.meetingMinutesBefore ?? 10);
    setCustomAmount(String(best.value));
    setCustomUnit(best.unit);
  }, [profile.meetingMinutesBefore, stopTonePreview]);
  useFocusEffect(
    useCallback(() => {
      resetUiState();
    }, [resetUiState])
  );

  // The toast after saving a setting names WHAT changed, e.g.
  // "Appearance changed to Dark" — instead of a generic "Settings saved".
  // The save effect below works out which setting changed and builds the
  // message; appearance and language don't live in the profile state, so
  // their pickers call scheduleSettingsToast() directly with the message.
  const changeToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleSettingsToast = useCallback(
    (message?: string) => {
      if (changeToastTimer.current) clearTimeout(changeToastTimer.current);
      changeToastTimer.current = setTimeout(
        () => showToast(message ?? t(getLanguage(), "settingsSaved"), "success"),
        900
      );
    },
    [showToast]
  );
  const changedMessage = useCallback(
    (settingKey: StringKey, valueLabel: string) =>
      t(lang, "settingChangedTo")
        .replace("{setting}", t(lang, settingKey))
        .replace("{value}", valueLabel),
    [lang]
  );
  const toggledMessage = useCallback(
    (settingKey: StringKey, on: boolean) =>
      t(lang, on ? "settingTurnedOn" : "settingTurnedOff").replace("{setting}", t(lang, settingKey)),
    [lang]
  );

  // The display name of a tone id, for toasts and the picker rows.
  const toneName = useCallback(
    (id: string) => t(lang, (TIMER_TONES.find((tone) => tone.id === id) ?? TIMER_TONES[0]).nameKey),
    [lang]
  );

  const prevProfileRef = useRef<ProfileSettings | null>(null);
  useEffect(() => {
    if (!loaded) return;
    const prev = prevProfileRef.current;
    prevProfileRef.current = profile;
    // Reset/Delete just removed the profile key from storage — skip this
    // one save, or the default profile would be written straight back.
    if (suppressProfileSaveRef.current) {
      suppressProfileSaveRef.current = false;
      return;
    }
    // A failed save is reported with an error toast.
    saveProfile(profile).then((ok) => {
      if (!ok) showToast(t(getLanguage(), "saveFailed"), "error");
    });
    rescheduleReminders(tasks, profile, lang);
    if (!prev) return; // First run after load: just record the baseline.
    // Work out what changed and name it in the toast. Only the first
    // change (in this order) is toasted, so a country change — which also
    // sets the week start and the weekend — toasts as the country, not as
    // three separate changes.
    const sameDays = (a?: number[], b?: number[]) =>
      (a ?? []).length === (b ?? []).length && (a ?? []).every((d, i) => d === (b ?? [])[i]);
    let message: string | null = null;
    if (prev.country !== profile.country) {
      message = changedMessage("country", countryName(profile.country ?? "") ?? profile.country);
    } else if (prev.fullName !== profile.fullName) {
      message = changedMessage("fullName", profile.fullName);
    } else if (prev.nickname !== profile.nickname) {
      message = changedMessage("nickname", profile.nickname);
    } else if (prev.birthday !== profile.birthday) {
      message = changedMessage("birthday", formatBirthday(profile.birthday));
    } else if (prev.startDay !== profile.startDay) {
      message = changedMessage("weekStart", startDayLabel(profile.startDay));
    } else if (prev.weekend !== profile.weekend || !sameDays(prev.weekendCustomDays, profile.weekendCustomDays)) {
      message = changedMessage("weekend", weekendLabel(profile.weekend ?? "sat-sun"));
    } else if (prev.notifCount !== profile.notifCount) {
      message = changedMessage("remindersPerDay", String(profile.notifCount));
    } else if (prev.notifType !== profile.notifType) {
      message = changedMessage(
        "reminderType",
        t(lang, profile.notifType === "random" ? "random" : "priority")
      );
    } else if (prev.meetingReminders !== profile.meetingReminders) {
      message = toggledMessage("meetingReminders", profile.meetingReminders);
    } else if (prev.meetingMinutesBefore !== profile.meetingMinutesBefore) {
      message = changedMessage("minutesBefore", leadTimeText(profile.meetingMinutesBefore, lang));
    } else if (prev.timerSoundOn !== profile.timerSoundOn) {
      message = toggledMessage("timerSound", profile.timerSoundOn ?? true);
    } else if (prev.timerSound !== profile.timerSound) {
      message = changedMessage("timerSound", toneName(profile.timerSound ?? "tone-01"));
    } else if (prev.notificationSound !== profile.notificationSound) {
      message = changedMessage("notificationSound", toneName(profile.notificationSound ?? "tone-06"));
    }
    if (message) scheduleSettingsToast(message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, loaded, tasks, lang, showToast, scheduleSettingsToast, changedMessage, toggledMessage, toneName]);

  useEffect(
    () => () => {
      if (changeToastTimer.current) clearTimeout(changeToastTimer.current);
    },
    []
  );

  const updateProfile = (patch: Partial<ProfileSettings>) =>
    setProfile((prev) => ({ ...prev, ...patch }));

  // Backup (moved in from the old Backups page): the weekly summary and
  // note for the print flow, and every backup action. The backup toggles
  // save through the profile save effect above, exactly as they did on
  // the old page (silent save, error toast only on failure).
  const summary = buildWeeklySummary(tasks, rules, history);
  const note = t(lang, summary.noteKey)
    .replace("{done}", String(summary.done))
    .replace("{total}", String(summary.total));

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

  // "Import past weeks": merge a backup file's archived weeks into the
  // app's archive — it ADDS past weeks, it never replaces anything.
  // The file's current week, rules, lists, profile and theme are ignored,
  // and a week that is already archived is skipped, not duplicated.
  const importPastWeeksFromFile = async () => {
    const picked = await pickBackupFile();
    if (picked.status === "cancelled") return;
    if (picked.status === "invalid") {
      showToast(t(lang, "importPastWeeksFailed"), "error");
      return;
    }
    const { imported } = await importPastWeeks(picked.data, currentWeekStart);
    if (imported === 0) {
      showToast(t(lang, "importPastWeeksNone"), "success");
    } else if (imported === 1) {
      showToast(t(lang, "importPastWeeksDoneOne"), "success");
    } else {
      showToast(t(lang, "importPastWeeksDoneMany").replace("{count}", String(imported)), "success");
    }
    await refresh();
  };

  // "Print your list": one button opens a week picker, then prints the
  // chosen week's list (this week by default, or an archived past week).
  const currentWeekStart = weekStartISO(new Date(), profile.startDay);
  const currentWeekNumber = isoWeekNumber(currentWeekStart);
  // The weeks to choose from: this week first (pre-selected), then the
  // archived past weeks, newest first. With no past data there is only
  // the current week.
  const weekOptions: { id: string; label: string }[] = [
    {
      id: "current",
      label: `${t(lang, "weekNumber").replace("{n}", String(currentWeekNumber))} — ${weekRangeText(profile.startDay, lang)} ${t(lang, "thisWeekTag")}`,
    },
    ...[...archive].reverse().map((w) => ({
      id: w.weekStart,
      label: `${t(lang, "weekNumber").replace("{n}", String(isoWeekNumber(w.weekStart)))} — ${formatWeekRange(w.weekStart, w.weekEnd, lang)}`,
    })),
  ];

  const openWeekPicker = () => {
    setPickedWeek("current");
    setWeekPickerOpen(true);
  };

  const printPickedWeek = async () => {
    setWeekPickerOpen(false);
    try {
      let html: string;
      if (pickedWeek === "current") {
        html = buildWeekHtml({
          tasks,
          lists,
          summary,
          note,
          weekRange: weekRangeText(profile.startDay, lang),
          weekNumber: currentWeekNumber,
          lang,
        });
      } else {
        const w = archive.find((a) => a.weekStart === pickedWeek);
        if (!w) return;
        const pastSummary = buildWeeklySummary(w.tasks, rules, history);
        const pastNote = t(lang, pastSummary.noteKey)
          .replace("{done}", String(pastSummary.done))
          .replace("{total}", String(pastSummary.total));
        html = buildWeekHtml({
          tasks: w.tasks,
          lists,
          summary: pastSummary,
          note: pastNote,
          weekRange: formatWeekRange(w.weekStart, w.weekEnd, lang),
          weekNumber: isoWeekNumber(w.weekStart),
          lang,
        });
      }
      await Print.printAsync({ html });
      showToast(t(lang, "printed"), "success");
    } catch {
      showToast(t(lang, "printFailed"), "error");
    }
  };

  // Danger Zone: "Reset the App" opens a type-to-confirm sheet — the
  // user must type "confirm delete" before it runs. The confirm button
  // stays disabled until the text matches.
  const openConfirm = () => {
    setConfirmText("");
    setConfirmResetOpen(true);
  };

  // "Reset the App": a full factory reset — every stored key is removed,
  // every scheduled reminder is cancelled, and the builtin lists and the
  // single default rule are saved back, so the app is exactly as a fresh
  // install. The profile is deliberately NOT saved back: with no profile
  // stored, onboarding shows again on next launch. The theme and language
  // keys are removed too, so the defaults (Automatic, English) apply.
  const doResetApp = async () => {
    await cancelAllReminders();
    await AsyncStorage.multiRemove([
      TASKS_KEY,
      LISTS_KEY,
      RULES_KEY,
      PROFILE_KEY,
      HISTORY_KEY,
      CURRENT_WEEK_KEY,
      ARCHIVE_KEY,
      NOTIFICATIONS_KEY,
      CONGRATULATIONS_KEY,
      THEME_KEY,
      LANGUAGE_KEY,
      LAST_BACKUP_KEY,
    ]);
    await saveLists(DEFAULT_LISTS);
    await saveRules(DEFAULT_RULES);
    suppressProfileSaveRef.current = true;
    setTasks([]);
    setRules(DEFAULT_RULES);
    setLists(DEFAULT_LISTS);
    setHistory([]);
    setArchive([]);
    setProfile(DEFAULT_PROFILE);
    setAppearance("automatic");
    setColorScheme("system");
    setLastBackupAtState(null);
    setMeetingOption("10");
    setCustomAmount("10");
    setCustomUnit("minutes");
    showToast(t(lang, "resetDone"), "success");
  };

  const confirmDangerAction = async () => {
    if (confirmText.trim().toLowerCase() !== "confirm delete") return;
    setConfirmResetOpen(false);
    setConfirmText("");
    await doResetApp();
  };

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
  const formatBirthday = (iso: string) => {
    if (!iso) return t(lang, "selectBirthday");
    const parts = iso.split("-").map((x) => parseInt(x, 10));
    if (parts.length === 3 && parts.every((x) => !Number.isNaN(x))) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return d.toLocaleDateString(localeFor(lang), { day: "numeric", month: "short", year: "numeric" });
    }
    return iso;
  };
  const birthdayLabel = formatBirthday(profile.birthday);

  const startDayLabel = (value: StartDay) =>
    value === "mon" ? t(lang, "monday") : value === "sun" ? t(lang, "sunday") : t(lang, "saturday");

  const weekendLabel = (value: WeekendOption) =>
    value === "fri-sat"
      ? t(lang, "weekendFriSat")
      : value === "fri"
        ? t(lang, "weekendFriOnly")
        : value === "custom"
          ? t(lang, "custom")
          : t(lang, "weekendSatSun");

  const appearanceLabel = (value: ThemeChoice) =>
    value === "automatic" ? t(lang, "automatic") : value === "dark" ? t(lang, "dark") : t(lang, "light");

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

  // Appearance: "automatic" follows the phone's system theme, so NativeWind
  // gets "system" for it; Light and Dark are passed through as-is.
  const setTheme = (theme: ThemeChoice) => {
    setAppearance(theme);
    setColorScheme(theme === "automatic" ? "system" : theme);
    saveTheme(theme);
  };

  // Picking a country sets the week start day and the weekend days from
  // it, so the user doesn't have to set them by hand. The manual pickers
  // below can still override afterwards.
  const applyCountry = (code: string) => {
    const info = weekInfoForCountry(code);
    const patch: Partial<ProfileSettings> = {
      country: code,
      startDay: info.startDay,
      weekend: info.weekend,
    };
    if (info.weekendCustomDays) patch.weekendCustomDays = info.weekendCustomDays;
    updateProfile(patch);
    setCountryPickerOpen(false);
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
      <Text
        className={`font-nunito-semibold ${
          selected ? "text-white dark:text-[#0F1E12]" : "text-[#1B2A1D] dark:text-[#F2EDE3]"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );

  const detailInput = (label: string, value: string, onChange: (v: string) => void) => (
    <View className="mb-2">
      <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-1">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={t(lang, "notSet")}
        placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
        className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border border-[#A7C957] dark:border-[#2A4A2C] text-[#1B2A1D] dark:text-[#F2EDE3]"
      />
    </View>
  );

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
      <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-4`}>{t(lang, "settings")}</Text>

      <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "personalInformation")}</Text>
      <View className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-4">
        {detailInput(t(lang, "fullName"), profile.fullName, (v) => updateProfile({ fullName: v }))}
        {detailInput(t(lang, "nickname"), profile.nickname, (v) => updateProfile({ nickname: v }))}
        <View className="mb-2">
          <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-1">{t(lang, "birthday")}</Text>
          <Pressable
            onPress={() => setBirthdaySheetOpen(true)}
            className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 justify-center border border-[#A7C957] dark:border-[#2A4A2C]"
          >
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{birthdayLabel}</Text>
          </Pressable>
        </View>
      </View>

      <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "appSettings")}</Text>
      <View className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-4">
        <View className="mb-3">
          <SettingsDropdown
            label={t(lang, "appearance")}
            valueLabel={appearanceLabel(appearance)}
            open={settingsMenu === "appearance"}
            onToggle={() => setSettingsMenu(settingsMenu === "appearance" ? null : "appearance")}
            options={[
              { id: "light", label: t(lang, "light") },
              { id: "dark", label: t(lang, "dark") },
              { id: "automatic", label: t(lang, "automatic") },
            ]}
            selectedId={appearance}
            onSelect={(id) => {
              const choice = id as ThemeChoice;
              setTheme(choice);
              setSettingsMenu(null);
              scheduleSettingsToast(changedMessage("appearance", appearanceLabel(choice)));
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
              const next = id as (typeof LANGUAGES)[number]["id"];
              setLanguage(next);
              setSettingsMenu(null);
              scheduleSettingsToast(
                changedMessage("language", LANGUAGES.find((l) => l.id === next)?.label ?? next)
              );
            }}
          />
        </View>
        <View className="mb-3">
          <Pressable
            onPress={() => setCountryPickerOpen(true)}
            className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
          >
            <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]" numberOfLines={1}>
              {t(lang, "country")}: {profile.country ? countryName(profile.country) ?? profile.country : t(lang, "notSet")}
            </Text>
            <AnimatedChevron open={countryPickerOpen} size={16} color="#386641" darkColor="#A8BFA5" />
          </Pressable>
        </View>
        <View className="mb-3">
          <SettingsDropdown
            label={t(lang, "weekStart")}
            valueLabel={startDayLabel(profile.startDay)}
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
                        ? "bg-[#386641] dark:bg-[#A8BFA5] border-[#386641] dark:border-[#A8BFA5]"
                        : "bg-[#FAF7EC] dark:bg-[#1C3320] border-[#A7C957] dark:border-[#2A4A2C]"
                    }`}
                  >
                    <Text
                      className={`font-nunito-semibold ${
                        selected ? "text-white dark:text-[#0F1E12]" : "text-[#1B2A1D] dark:text-[#F2EDE3]"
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
        <View className="border-t border-[#A7C957] dark:border-[#2A4A2C] my-3" />
        {/* Timer sound: one line with an on/off toggle. When it is on, the
            tone picker below appears; when it is off, the timer plays no
            tone when it finishes. */}
        <View className="flex-row items-center justify-between py-1 mb-2">
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{t(lang, "timerSound")}</Text>
          <Switch
            value={profile.timerSoundOn ?? true}
            onValueChange={(v) => updateProfile({ timerSoundOn: v })}
            trackColor={{ false: "#A7C957", true: "#386641" }}
            thumbColor="#F2E8CF"
            ios_backgroundColor="#A7C957"
          />
        </View>
        {(profile.timerSoundOn ?? true) ? (
          <View className="mb-3">
            <Pressable
              onPress={() => setToneSheetOpen(true)}
              className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
            >
              <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]" numberOfLines={1}>
                {toneName(profile.timerSound ?? "tone-01")}
              </Text>
              <AnimatedChevron open={toneSheetOpen} size={16} color="#386641" darkColor="#A8BFA5" />
            </Pressable>
          </View>
        ) : null}
      </View>

      <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "notifications")}</Text>
      <View className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-4">
        <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">
          {t(lang, "taskReminders")}
        </Text>
        <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "remindersPerDay")}</Text>
        <View className="flex-row items-center gap-3 mb-3">
          <PressIcon
            name="minus"
            onPress={() => updateProfile({ notifCount: Math.max(0, profile.notifCount - 1) })}
            size={18}
            color="#1B2A1D"
            darkColor="#F2EDE3"
            pressableClassName="w-10 h-10 rounded-full border border-[#A7C957] dark:border-[#2A4A2C] items-center justify-center"
          />
          <Text className="text-lg text-[#1B2A1D] dark:text-[#F2EDE3]">{profile.notifCount}</Text>
          <PressIcon
            name="plus"
            onPress={() => updateProfile({ notifCount: Math.min(5, profile.notifCount + 1) })}
            size={18}
            color="#1B2A1D"
            darkColor="#F2EDE3"
            pressableClassName="w-10 h-10 rounded-full border border-[#A7C957] dark:border-[#2A4A2C] items-center justify-center"
          />
        </View>
        <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "reminderType")}</Text>
        <View className="flex-row gap-2 mb-2">
          {chip(profile.notifType === "random", t(lang, "random"), () => updateProfile({ notifType: "random" as NotifType }))}
          {chip(profile.notifType === "priority", t(lang, "priority"), () => updateProfile({ notifType: "priority" as NotifType }))}
        </View>
        <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]">
          {profile.notifCount === 0
            ? t(lang, "remindersOff")
            : t(lang, "reminderPreview").replace("{n}", String(profile.notifCount))}
        </Text>

        <View className="border-t border-[#A7C957] dark:border-[#2A4A2C] my-3" />

        <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">
          {t(lang, "meetingReminders")}
        </Text>
        <View className="flex-row items-center justify-between py-1 mb-2">
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{t(lang, "meetingReminders")}</Text>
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
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "minutesBefore")}</Text>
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
                  placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
                  className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border border-[#A7C957] dark:border-[#2A4A2C] text-[#1B2A1D] dark:text-[#F2EDE3]"
                />
                <View className="flex-row gap-2 mt-2">
                  {chip(customUnit === "minutes", t(lang, "minutes"), () => handleCustomUnit("minutes"))}
                  {chip(customUnit === "hours", t(lang, "hours"), () => handleCustomUnit("hours"))}
                  {chip(customUnit === "days", t(lang, "days"), () => handleCustomUnit("days"))}
                </View>
              </View>
            ) : null}
            <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]">
              {t(lang, "meetingRemindersOn").replace("{duration}", leadTimeText(profile.meetingMinutesBefore, lang))}
            </Text>
          </>
        ) : (
          <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]">{t(lang, "meetingRemindersOff")}</Text>
        )}

        <View className="border-t border-[#A7C957] dark:border-[#2A4A2C] my-3" />

        <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">
          {t(lang, "notificationSound")}
        </Text>
        <View className="mb-2">
          <Pressable
            onPress={() => setNotifToneSheetOpen(true)}
            className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12"
          >
            <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]" numberOfLines={1}>
              {toneName(profile.notificationSound ?? "tone-06")}
            </Text>
            <AnimatedChevron open={notifToneSheetOpen} size={16} color="#386641" darkColor="#A8BFA5" />
          </Pressable>
        </View>
        <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]">{t(lang, "notifSoundDevBuild")}</Text>
      </View>

      <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">{t(lang, "backup")}</Text>
      <View className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-4">
        <View className="flex-row items-center justify-between py-1">
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{t(lang, "googleDrive")}</Text>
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
              className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "backupToDrive")}</Text>
            </Pressable>
            <Pressable
              onPress={restoreFromDrive}
              className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "restoreFromDrive")}</Text>
            </Pressable>
            {lastBackupAt ? (
              <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-2">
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
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{t(lang, "icloud")}</Text>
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
              className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "restoreFromFile")}</Text>
            </Pressable>
            <Pressable
              onPress={importPastWeeksFromFile}
              className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "importPastWeeks")}</Text>
            </Pressable>
            <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-2">{t(lang, "icloudHint")}</Text>
          </>
        ) : null}
        <Pressable
          onPress={downloadBackup}
          className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center mb-2"
        >
          <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "downloadBackup")}</Text>
        </Pressable>
        <Pressable
          onPress={openWeekPicker}
          className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center mb-2"
        >
          <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "printYourList")}</Text>
        </Pressable>
      </View>

      <Text className="text-base font-nunito-semibold text-red-600 mb-2">{t(lang, "dangerZone")}</Text>
      <View className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-4">
        <Pressable
          onPress={openConfirm}
          className="rounded-full px-4 py-3 items-center border border-red-500"
        >
          <Text className="text-red-600 font-nunito-semibold">{t(lang, "resetApp")}</Text>
        </Pressable>
      </View>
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
      <CountryPicker
        visible={countryPickerOpen}
        selected={profile.country ?? ""}
        onClose={() => setCountryPickerOpen(false)}
        onSelect={applyCountry}
      />
      <BottomSheetModal visible={weekPickerOpen} onClose={() => setWeekPickerOpen(false)}>
        <Text className="text-lg font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-3">{t(lang, "chooseWeek")}</Text>
        {weekOptions.map((option, i) => {
          const isSelected = option.id === pickedWeek;
          return (
            <Pressable
              key={option.id}
              onPress={() => setPickedWeek(option.id)}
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
              <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{option.label}</Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={printPickedWeek}
          className="bg-[#386641] dark:bg-[#A8BFA5] rounded-full px-4 py-3 items-center mt-4"
        >
          <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">{t(lang, "print")}</Text>
        </Pressable>
      </BottomSheetModal>
      {/* Timer sound picker: tapping a tone plays a preview of it and
          selects it. The tone plays when a Focus timer finishes. */}
      <BottomSheetModal
        visible={toneSheetOpen}
        onClose={() => {
          setToneSheetOpen(false);
          stopTonePreview();
        }}
      >
        <Text className="text-lg font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-3">{t(lang, "timerSound")}</Text>
        {TIMER_TONES.map((tone, i) => {
          const isSelected = (profile.timerSound ?? "tone-01") === tone.id;
          return (
            <Pressable
              key={tone.id}
              onPress={() => {
                updateProfile({ timerSound: tone.id });
                void previewTone(tone.id);
              }}
              className={`flex-row items-center px-4 py-3 ${
                i < TIMER_TONES.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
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
              <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{toneName(tone.id)}</Text>
            </Pressable>
          );
        })}
      </BottomSheetModal>
      {/* Notification sound picker: the same tones. Tapping one plays a
          preview and selects it. The chosen tone sounds on reminders and
          the timer alert in a development build; in Expo Go the phone's
          default notification sound plays instead. */}
      <BottomSheetModal
        visible={notifToneSheetOpen}
        onClose={() => {
          setNotifToneSheetOpen(false);
          stopTonePreview();
        }}
      >
        <Text className="text-lg font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-3">{t(lang, "notificationSound")}</Text>
        {TIMER_TONES.map((tone, i) => {
          const isSelected = (profile.notificationSound ?? "tone-06") === tone.id;
          return (
            <Pressable
              key={tone.id}
              onPress={() => {
                updateProfile({ notificationSound: tone.id });
                void previewTone(tone.id);
              }}
              className={`flex-row items-center px-4 py-3 ${
                i < TIMER_TONES.length - 1 ? "border-b border-gray-100 dark:border-[#2A4A2C]" : ""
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
              <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{toneName(tone.id)}</Text>
            </Pressable>
          );
        })}
      </BottomSheetModal>
      {/* Danger Zone confirmation: type "confirm delete" to proceed. The
          confirm button stays disabled until the text matches. */}
      <BottomSheetModal
        visible={confirmResetOpen}
        onClose={() => {
          setConfirmResetOpen(false);
          setConfirmText("");
        }}
      >
        <Text className="text-lg font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-3">
          {t(lang, "resetAppTitle")}
        </Text>
        <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3] mb-3">
          {t(lang, "resetAppWarning")}
        </Text>
        <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mb-2">{t(lang, "typeConfirmHint")}</Text>
        <TextInput
          value={confirmText}
          onChangeText={setConfirmText}
          placeholder="confirm delete"
          placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
          autoCapitalize="none"
          autoCorrect={false}
          className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border border-[#A7C957] dark:border-[#2A4A2C] text-[#1B2A1D] dark:text-[#F2EDE3] mb-3"
        />
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => {
              setConfirmResetOpen(false);
              setConfirmText("");
            }}
            className="flex-1 rounded-full px-4 py-3 items-center border border-[#A7C957] dark:border-[#2A4A2C]"
          >
            <Text className="text-[#1B2A1D] dark:text-[#F2EDE3] font-nunito-semibold">{t(lang, "cancel")}</Text>
          </Pressable>
          <Pressable
            onPress={confirmDangerAction}
            disabled={confirmText.trim().toLowerCase() !== "confirm delete"}
            className={`flex-1 rounded-full px-4 py-3 items-center ${
              confirmText.trim().toLowerCase() === "confirm delete" ? "bg-red-600" : "bg-red-200 dark:bg-[#2A4A2C] opacity-60"
            }`}
          >
            <Text className="text-white font-nunito-semibold">
              {t(lang, "reset")}
            </Text>
          </Pressable>
        </View>
      </BottomSheetModal>
      </ScrollView>
    </View>
  );
}
