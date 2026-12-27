import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AnimatedChevron } from "./AnimatedGlyph";
import CountryPicker from "./CountryPicker";
import { useToast } from "./Toast";
import { countryName, weekInfoForCountry } from "../data/countries";
import { detectCountryCode } from "../utils/detectCountry";
import { t, useLanguage } from "../i18n/strings";
import { DEFAULT_PROFILE, saveProfile } from "../storage/settings";
import { ensureWelcomeNotification } from "../storage/notifications";
import { useResponsive } from "../utils/responsive";

// First-run setup, shown before the tabs when the app is opened for the
// first time (fresh install — no profile saved yet). It asks for exactly
// two things: the country where the user lives, and the nickname they
// want to be called. The country is suggested from the device's IP and
// shown at the top of the dropdown — the user taps it to select it, or
// picks any other country; the field stays blank until they pick. The
// country sets the week start day and the weekend days automatically;
// the manual pickers on the Settings page can still override afterwards.
// Existing users (a profile is already saved) never see this screen.
export default function Onboarding({ onDone }: { onDone: () => void }) {
  const lang = useLanguage();
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  const resp = useResponsive();
  const { showToast } = useToast();
  const [country, setCountry] = useState("");
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [nickname, setNickname] = useState("");
  const [nicknameFocused, setNicknameFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  // The country suggested from the device's IP (shown at the top of the
  // country dropdown). The field itself stays blank until the user picks
  // — the suggestion only shows in the dropdown. Null when detection
  // failed, so the dropdown is just the plain list.
  const [suggestedCountry, setSuggestedCountry] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    detectCountryCode().then((code) => {
      if (!cancelled && code) setSuggestedCountry(code);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const ready = country !== "" && nickname.trim() !== "";

  const finish = async () => {
    if (!ready || saving) return;
    setSaving(true);
    const info = weekInfoForCountry(country);
    const profile = {
      ...DEFAULT_PROFILE,
      country,
      nickname: nickname.trim(),
      startDay: info.startDay,
      weekend: info.weekend,
      weekendCustomDays: info.weekendCustomDays ?? DEFAULT_PROFILE.weekendCustomDays,
    };
    const ok = await saveProfile(profile);
    if (!ok) {
      setSaving(false);
      showToast(t(lang, "saveFailed"), "error");
      return;
    }
    // The user just joined — seed the welcome notification for the inbox.
    await ensureWelcomeNotification();
    onDone();
  };

  return (
    <View
      className="flex-1 bg-[#F2E8CF] dark:bg-[#0F1E12]"
      style={{ paddingTop: Math.max(48, insets.top + 12) }}
    >
      <View className={`flex-1 ${resp.padClass}`} style={resp.contentStyle}>
        <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3]`}>
          {t(lang, "onboardingTitle")}
        </Text>
        <Text className="text-gray-500 dark:text-[#A8BFA5] mb-6">
          {t(lang, "onboardingSubtitle")}
        </Text>

        <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3] mb-2">
          {t(lang, "onboardingCountry")}
        </Text>
        <Pressable
          onPress={() => setCountryPickerOpen(true)}
          className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] border border-[#A7C957] dark:border-[#2A4A2C] rounded-2xl px-4 h-12 mb-5"
        >
          <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]" numberOfLines={1}>
            {country ? countryName(country) ?? country : t(lang, "selectCountry")}
          </Text>
          <AnimatedChevron open={countryPickerOpen} size={16} color="#386641" darkColor="#A8BFA5" />
        </Pressable>

        <View className="flex-row items-baseline mb-2">
          <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3]">
            {t(lang, "onboardingNickname")}
          </Text>
          <Text className="text-base font-nunito-semibold text-[#C0392B] dark:text-[#E57373]"> *</Text>
        </View>
        <TextInput
          value={nickname}
          onChangeText={setNickname}
          onFocus={() => setNicknameFocused(true)}
          onBlur={() => setNicknameFocused(false)}
          placeholder={t(lang, "nicknamePlaceholder")}
          placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
          className={`bg-[#FAF7EC] dark:bg-[#1C3320] rounded-2xl px-4 h-12 text-base border text-[#1B2A1D] dark:text-[#F2EDE3] mb-6 ${
            nicknameFocused ? "border-[#386641] dark:border-[#A8BFA5]" : "border-[#A7C957] dark:border-[#2A4A2C]"
          }`}
        />

        <Pressable
          onPress={finish}
          disabled={!ready || saving}
          className={`rounded-full px-4 py-3 items-center ${
            ready && !saving ? "bg-[#386641] dark:bg-[#A8BFA5]" : "bg-[#A7C957] dark:bg-[#2A4A2C] opacity-50"
          }`}
        >
          <Text className="text-white dark:text-[#0F1E12] font-nunito-semibold">
            {t(lang, "getStarted")}
          </Text>
        </Pressable>
      </View>
      <CountryPicker
        visible={countryPickerOpen}
        selected={country}
        suggestedCode={suggestedCountry}
        onClose={() => setCountryPickerOpen(false)}
        onSelect={(code) => {
          setCountry(code);
          setCountryPickerOpen(false);
        }}
      />
    </View>
  );
}
