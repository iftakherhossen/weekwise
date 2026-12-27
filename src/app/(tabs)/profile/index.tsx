import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon, type IconName } from "../../../components/AnimatedGlyph";
import { t, useLanguage } from "../../../i18n/strings";
import { useResponsive } from "../../../utils/responsive";
import { DEFAULT_PROFILE, loadProfile } from "../../../storage/settings";

// The Profile hub — a menu, not the old accordions. Four options, each
// opening its own page: Settings, Weekly summary, Rule Book, Lists.
// (Backup lives in Settings now, as a card — there is no Backups page.)
const OPTIONS: { key: "settings" | "weeklySummary" | "rulesTitle" | "lists"; icon: IconName; href: string }[] = [
  { key: "settings", icon: "settings", href: "/profile/settings" },
  { key: "weeklySummary", icon: "chart", href: "/profile/summary" },
  { key: "rulesTitle", icon: "book", href: "/profile/rules" },
  { key: "lists", icon: "list", href: "/profile/lists" },
];

export default function ProfileHubScreen() {
  const lang = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const resp = useResponsive();
  const scrollRef = useRef<ScrollView | null>(null);
  // The header row links to the user's own page at /profile/<nickname>,
  // so the nickname (and full name, shown under it) is loaded fresh
  // every time the hub is opened — including after an edit on that page.
  const [nickname, setNickname] = useState("");
  const [fullName, setFullName] = useState("");

  // Returning to the hub always opens it from the beginning: the page
  // scrolls back to the top instead of where it was left.
  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      (async () => {
        const saved = await loadProfile();
        const prof = { ...DEFAULT_PROFILE, ...(saved ?? {}) };
        setNickname(prof.nickname);
        setFullName(prof.fullName);
      })();
    }, [])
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
        <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3]`}>
          {t(lang, "profileTitle")}
        </Text>
        <Text className="text-gray-500 dark:text-[#A8BFA5] mb-4">{t(lang, "profileSubtitle")}</Text>
        {nickname || fullName ? (
          <Pressable
            onPress={() => router.push(`/profile/${encodeURIComponent(nickname || fullName)}` as never)}
            className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-2 flex-row items-center"
          >
            <View className="w-10 h-10 rounded-full bg-[#A7C957] dark:bg-[#2A4A2C] items-center justify-center mr-3">
              <AppIcon name="person" size={20} color="#1B2A1D" darkColor="#F2EDE3" />
            </View>
            <View className="flex-1">
              <Text className="text-lg font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3]" numberOfLines={1}>
                {nickname || fullName}
              </Text>
              {fullName && nickname && fullName !== nickname ? (
                <Text className="text-sm text-gray-500 dark:text-[#A8BFA5]" numberOfLines={1}>
                  {fullName}
                </Text>
              ) : null}
            </View>
            <AppIcon name="chevronRight" size={18} color="#386641" darkColor="#A8BFA5" />
          </Pressable>
        ) : null}
        {OPTIONS.map((option) => (
          <Pressable
            key={option.key}
            onPress={() => router.push(option.href as never)}
            className="bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-2 flex-row items-center"
          >
            <View className="w-10 h-10 rounded-full bg-[#A7C957] dark:bg-[#2A4A2C] items-center justify-center mr-3">
              <AppIcon name={option.icon} size={20} color="#1B2A1D" darkColor="#F2EDE3" />
            </View>
            <Text className="flex-1 text-lg font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3]">
              {t(lang, option.key)}
            </Text>
            <AppIcon name="chevronRight" size={18} color="#386641" darkColor="#A8BFA5" />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
