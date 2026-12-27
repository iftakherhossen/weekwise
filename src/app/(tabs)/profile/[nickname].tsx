import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BirthdayCalendar from "../../../components/BirthdayCalendar";
import { useToast } from "../../../components/Toast";
import { getLanguage, localeFor, t, useLanguage, type StringKey } from "../../../i18n/strings";
import {
  DEFAULT_PROFILE,
  loadProfile,
  saveProfile,
  type ProfileSettings,
} from "../../../storage/settings";
import { useResponsive } from "../../../utils/responsive";

// Personal information — moved out of Settings onto its own page at
// /profile/<nickname>. The same three fields Settings used to show
// (full name, nickname, birthday), editable in place: every change is
// saved automatically, with a toast naming what changed — the same
// auto-save behaviour the fields had in Settings. The nickname in the
// route is the profile being shown; this is a local single-user app, so
// it is always the current user's own profile.
export default function ProfileDetailScreen() {
  const { nickname } = useLocalSearchParams<{ nickname: string }>();
  const lang = useLanguage();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  const resp = useResponsive();
  const { showToast } = useToast();
  const [profile, setProfile] = useState<ProfileSettings>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);
  const [birthdaySheetOpen, setBirthdaySheetOpen] = useState(false);
  const scrollRef = useRef<ScrollView | null>(null);

  const refresh = useCallback(async () => {
    const saved = await loadProfile();
    // Merge over the defaults so profiles saved before a setting existed
    // still get a value instead of undefined.
    setProfile({ ...DEFAULT_PROFILE, ...(saved ?? {}) });
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoaded(true);
    })();
  }, [refresh]);

  // Returning to the page reloads the saved profile and opens it from
  // the beginning, with any open birthday sheet closed.
  useFocusEffect(
    useCallback(() => {
      refresh();
      setBirthdaySheetOpen(false);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [refresh])
  );

  // The toast after saving names WHAT changed, e.g.
  // "Nickname changed to Iftakher" — instead of a generic "Settings saved".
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

  const updateProfile = (patch: Partial<ProfileSettings>) =>
    setProfile((prev) => ({ ...prev, ...patch }));

  const prevProfileRef = useRef<ProfileSettings | null>(null);
  useEffect(() => {
    if (!loaded) return;
    const prev = prevProfileRef.current;
    prevProfileRef.current = profile;
    // A failed save is reported with an error toast.
    saveProfile(profile).then((ok) => {
      if (!ok) showToast(t(getLanguage(), "saveFailed"), "error");
    });
    if (!prev) return; // First run after load: just record the baseline.
    // Work out what changed and name it in the toast.
    let message: string | null = null;
    if (prev.fullName !== profile.fullName) {
      message = changedMessage("fullName", profile.fullName);
    } else if (prev.nickname !== profile.nickname) {
      message = changedMessage("nickname", profile.nickname);
    } else if (prev.birthday !== profile.birthday) {
      message = changedMessage("birthday", formatBirthday(profile.birthday));
    }
    if (message) scheduleSettingsToast(message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, loaded, lang, showToast, scheduleSettingsToast, changedMessage]);

  useEffect(
    () => () => {
      if (changeToastTimer.current) clearTimeout(changeToastTimer.current);
    },
    []
  );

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

  // The title is the live nickname, so it follows an edit; the route
  // param is the fallback, then the section label.
  const title = profile.nickname || nickname || t(lang, "personalInformation");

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
        <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-4`}>
          {title}
        </Text>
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
