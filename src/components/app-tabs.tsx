import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Pressable, Text, View } from "react-native";
// The headless Tabs pieces live in "expo-router/ui" — the "expo-router"
// root does NOT export TabList/TabSlot/TabTrigger (importing them from
// there gives undefined and crashes on launch). Do NOT move this import.
import { Tabs, TabList, TabSlot, TabTrigger } from "expo-router/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppIcon, type IconName } from "@/components/AnimatedGlyph";
import { t, useLanguage, type StringKey } from "@/i18n/strings";
import { loadNotifications, subscribeToNotifications } from "@/storage/notifications";

// Custom tab bar (expo-router v6 headless Tabs): a deep-green bar with
// bigger white icons, no labels. The active icon is slightly bigger
// (it springs up) and the inactive ones are faded. Long-pressing a tab
// shows its name as a small tooltip above the bar.
//
// NOTE: expo-router v6 Tabs is headless — it has no `tabBar` prop.
// The tabs are declared with TabTrigger inside TabList, and each
// TabTrigger handles its own press (it emits `tabPress` and navigates
// using the navigation object from context). That is why the old
// `navigation` prop was undefined and tapping a tab crashed: the old
// `tabBar` prop was ignored by v6 Tabs, so the bar never received a
// navigation object. Do NOT go back to the `tabBar` prop.
//
// NOTE 2: the TabTriggers MUST be passed to CustomTabBar as its children
// (see AppTabs below) — they must NOT be rendered inside CustomTabBar
// itself. The Tabs parser only reads the element tree it is given: it
// descends into Fragments and TabList (unwrapping one `asChild` level),
// but it cannot see through an opaque component. When the triggers were
// rendered inside CustomTabBar, the parser found zero triggers, so no
// tab screens were declared, the "No screens are declared" warning
// appeared, and tapping a tab did nothing. Do NOT move the trigger
// list back into CustomTabBar.

const TABS = [
  { name: "index", href: "/", icon: "calendar", labelKey: "week" },
  { name: "focus", href: "/focus", icon: "timer", labelKey: "focus" },
  { name: "notifications", href: "/notifications", icon: "bell", labelKey: "notifications" },
  { name: "profile", href: "/profile", icon: "person", labelKey: "profile" },
] as const;

function TabButton({
  icon,
  label,
  showTooltip,
  showDot,
  isFocused,
  onPress,
  onLongPress,
  onPressOut,
}: {
  icon: IconName;
  label: string;
  showTooltip: boolean;
  // showDot is the unread dot on the Notifications bell (see AppTabs).
  showDot?: boolean;
  // isFocused / onPress / onLongPress come from the TabTrigger (via its
  // asChild Slot). onPressOut is passed directly on this element.
  isFocused?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  onPressOut?: () => void;
}) {
  // The active icon springs a little bigger; the inactive ones sit at
  // normal size and are faded (opacity below).
  const scale = useRef(new Animated.Value(isFocused ? 1.15 : 1)).current;
  useEffect(() => {
    Animated.spring(scale, {
      toValue: isFocused ? 1.15 : 1,
      useNativeDriver: true,
      speed: 30,
      bounciness: 10,
    }).start();
  }, [isFocused, scale]);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressOut={onPressOut}
      delayLongPress={400}
      className="flex-1 items-center justify-center py-2"
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {showTooltip ? (
        <View className="absolute -top-1 bg-[#1B2A1D] rounded-full px-3 py-1.5">
          <Text className="text-white text-sm font-nunito-semibold">{label}</Text>
        </View>
      ) : null}
      <Animated.View style={{ transform: [{ scale }], opacity: isFocused ? 1 : 0.5 }}>
        <View>
          <AppIcon name={icon} size={26} color="#FFFFFF" />
          {showDot ? (
            // Unread dot on the bell — same 10px dot as the inbox rows
            // (deep green in light mode, light green in dark mode). The
            // thin white ring keeps it visible on the deep-green bar,
            // where the deep-green dot alone would blend in.
            <View className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#386641] dark:bg-[#A7C957] border border-white" />
          ) : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

// The green bar itself — just the wrapper. The TabTriggers come in as
// children from AppTabs (see NOTE 2 above). The two Views the bar used
// to have (outer for the background + bottom padding, inner flex-row
// with height 56) are merged into one View, because the triggers must
// be the direct children of this View for the Tabs parser to see them:
// an inner View between the bar and the triggers would hide them again.
// The merged View is exactly the same size: height 56 + bottom padding,
// with the background covering the whole bar.
function CustomTabBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 8);
  return (
    <View
      style={{ backgroundColor: "#386641", paddingBottom: bottom, height: 56 + bottom }}
      className="flex-row"
    >
      {children}
    </View>
  );
}

export default function AppTabs() {
  const lang = useLanguage();
  // Which tab's name tooltip is showing (long-press), if any.
  const [tooltipIndex, setTooltipIndex] = useState<number | null>(null);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Unread dot on the Notifications bell: true when at least one inbox
  // notification is unread. Re-checked on mount and whenever the inbox
  // is saved (a notification is read, added or deleted), so the dot goes
  // away the moment the last unread one is read — even while the user is
  // still on the Notifications tab.
  const [hasUnread, setHasUnread] = useState(false);
  const refreshUnread = useCallback(async () => {
    const list = await loadNotifications();
    setHasUnread(list.some((item) => !item.read));
  }, []);
  useEffect(() => {
    refreshUnread();
    return subscribeToNotifications(refreshUnread);
  }, [refreshUnread]);

  const showTooltip = (index: number) => {
    if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    setTooltipIndex(index);
    // Hide by itself after a short time, in case the press-out is missed.
    tooltipTimer.current = setTimeout(() => setTooltipIndex(null), 1500);
  };
  const hideTooltip = () => {
    if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    setTooltipIndex(null);
  };

  return (
    <Tabs>
      <TabSlot />
      <TabList asChild>
        <CustomTabBar>
          {TABS.map((tab, index) => (
            <TabTrigger
              key={tab.name}
              name={tab.name}
              href={tab.href}
              asChild
              // Long-press only shows the tab name — it must NOT switch
              // tabs. preventDefault stops the trigger's own long-press
              // navigation (it checks isDefaultPrevented before switching).
              onLongPress={(e) => {
                showTooltip(index);
                e.preventDefault();
              }}
            >
              <TabButton
                icon={tab.icon as IconName}
                label={t(lang, tab.labelKey as StringKey)}
                showTooltip={tooltipIndex === index}
                showDot={tab.name === "notifications" && hasUnread}
                onPressOut={hideTooltip}
              />
            </TabTrigger>
          ))}
        </CustomTabBar>
      </TabList>
    </Tabs>
  );
}
