import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomSheetModal from "../../components/BottomSheetModal";
import { AppIcon, type IconName } from "../../components/AnimatedGlyph";
import { localeFor, t, useLanguage } from "../../i18n/strings";
import { loadNotifications, markNotificationRead, type AppNotification } from "../../storage/notifications";
import { useResponsive } from "../../utils/responsive";

// The icon for a notification, by its type: a party popper for the
// welcome message, a clock for reminders, a trophy for congratulations.
const iconForType = (type: AppNotification["type"]): IconName =>
  type === "welcome" ? "party" : type === "reminder" ? "clock" : "trophy";

// The Notifications tab — the inbox. It lists every notification the app
// has sent, newest first. Each row shows an icon by type, the title, and
// the description's first line only, truncated to one line with an
// ellipsis. Tapping a row opens a sheet with the title, the full message
// and the date the app sent it.
export default function NotificationsScreen() {
  const lang = useLanguage();
  const insets = useSafeAreaInsets();
  const resp = useResponsive();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [selected, setSelected] = useState<AppNotification | null>(null);
  // Revisiting this tab always opens it from the top (see the focus
  // effect below).
  const scrollRef = useRef<ScrollView | null>(null);

  const refresh = useCallback(async () => {
    const list = await loadNotifications();
    // Newest first.
    setItems([...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }, []);

  // Opening a notification marks it as read (the dot disappears) — the
  // list updates straight away, so the dot is gone when the sheet closes.
  const openItem = useCallback(async (item: AppNotification) => {
    setSelected(item);
    await markNotificationRead(item.id);
    setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // Revisiting this tab always opens it from the top: the page scrolls
  // back to the top instead of staying where it was left.
  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  const sentLabel = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(localeFor(lang), {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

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
        <Text className={`${resp.titleClass} font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-4`}>
          {t(lang, "notifications")}
        </Text>
        {items.length === 0 ? (
          <Text className="text-base text-gray-500 dark:text-[#A8BFA5]">
            {t(lang, "notificationsEmpty")}
          </Text>
        ) : (
          items.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => openItem(item)}
              className="flex-row items-center bg-[#FAF7EC] dark:bg-[#1C3320] dark:border dark:border-[#2A4A2C] rounded-2xl px-4 py-3 mb-2"
            >
              <View className="w-10 h-10 rounded-full bg-[#A7C957] dark:bg-[#2A4A2C] items-center justify-center mr-3">
                <AppIcon name={iconForType(item.type)} size={20} color="#1B2A1D" darkColor="#F2EDE3" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3]" numberOfLines={1}>
                  {item.title}
                </Text>
                <Text
                  className="text-sm text-gray-500 dark:text-[#A8BFA5]"
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {item.message.split("\n")[0]}
                </Text>
              </View>
              {item.read ? null : (
                <View className="w-2.5 h-2.5 rounded-full bg-[#386641] dark:bg-[#A7C957] ml-2" />
              )}
            </Pressable>
          ))
        )}
      </ScrollView>
      <BottomSheetModal visible={selected !== null} onClose={() => setSelected(null)}>
        {selected ? (
          <View>
            <View className="flex-row items-center mb-3">
              <View className="w-10 h-10 rounded-full bg-[#A7C957] dark:bg-[#2A4A2C] items-center justify-center mr-3">
                <AppIcon name={iconForType(selected.type)} size={20} color="#1B2A1D" darkColor="#F2EDE3" />
              </View>
              <Text className="text-lg font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] flex-1">
                {selected.title}
              </Text>
            </View>
            <Text className="text-base text-[#1B2A1D] dark:text-[#F2EDE3]">{selected.message}</Text>
            <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] mt-3">
              {t(lang, "sentOn")} {sentLabel(selected.createdAt)}
            </Text>
          </View>
        ) : null}
      </BottomSheetModal>
    </View>
  );
}
