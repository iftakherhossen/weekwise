// Animated icons for Weekwise.
//
// The existing animated-icon.tsx is the Expo splash/logo component, not a
// reusable icon, so the icon animations here use React Native's built-in
// Animated API (the same API the Toast already uses) — no new package, no
// extra setup, and it works the same on iOS and Android.
//
// Icons are proper system icons: SF Symbols on iOS, Material Symbols on
// Android (expo-symbols, already installed), with a text-glyph fallback so
// an icon is never blank if a symbol name is missing on a platform.

import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, Text } from "react-native";
import { SymbolView } from "expo-symbols";
import { useColorScheme } from "nativewind";

// System icon names per platform, plus the text glyph used as a fallback.
const ICONS = {
  plus: { ios: "plus", android: "add", fallback: "+" },
  search: { ios: "magnifyingglass", android: "search", fallback: "⌕" },
  play: { ios: "play.fill", android: "play_arrow", fallback: "▶" },
  pause: { ios: "pause.fill", android: "pause", fallback: "❚❚" },
  prev: { ios: "backward.end.fill", android: "skip_previous", fallback: "⏮" },
  next: { ios: "forward.end.fill", android: "skip_next", fallback: "⏭" },
  chevronDown: { ios: "chevron.down", android: "keyboard_arrow_down", fallback: "▼" },
  chevronRight: { ios: "chevron.right", android: "chevron_right", fallback: "›" },
  chevronLeft: { ios: "chevron.left", android: "chevron_left", fallback: "‹" },
  chevronsLeft: { ios: "chevron.left.2", android: "keyboard_double_arrow_left", fallback: "‹‹" },
  chevronsRight: { ios: "chevron.right.2", android: "keyboard_double_arrow_right", fallback: "››" },
  check: { ios: "checkmark", android: "check", fallback: "✓" },
  close: { ios: "xmark", android: "close", fallback: "✕" },
  more: { ios: "ellipsis", android: "more_vert", fallback: "⋮" },
  minus: { ios: "minus", android: "remove", fallback: "−" },
  reset: { ios: "arrow.counterclockwise", android: "restart_alt", fallback: "↺" },
  shuffle: { ios: "shuffle", android: "shuffle", fallback: "⤨" },
  // Tab bar icons (used by the custom tab bar in app-tabs.tsx).
  calendar: { ios: "calendar", android: "calendar_today", fallback: "▦" },
  list: { ios: "list.bullet", android: "list", fallback: "☰" },
  timer: { ios: "timer", android: "timer", fallback: "◷" },
  book: { ios: "book", android: "menu_book", fallback: "▤" },
  person: { ios: "person", android: "person", fallback: "◉" },
  bell: { ios: "bell", android: "notifications", fallback: "🔔" },
  // Notification inbox icons (by notification type).
  party: { ios: "party.popper", android: "celebration", fallback: "🎉" },
  clock: { ios: "clock", android: "schedule", fallback: "◷" },
  trophy: { ios: "trophy", android: "emoji_events", fallback: "🏆" },
  // Profile hub icons.
  settings: { ios: "gearshape", android: "settings", fallback: "⚙" },
  chart: { ios: "chart.bar", android: "bar_chart", fallback: "▮" },
  cloud: { ios: "icloud", android: "cloud", fallback: "☁" },
} as const;

export type IconName = keyof typeof ICONS;

function useIconTint(color?: string, darkColor?: string) {
  const { colorScheme } = useColorScheme();
  return colorScheme === "dark" ? darkColor ?? color : color;
}

type IconProps = {
  name?: IconName;
  glyph?: string;
  size?: number;
  color?: string;
  darkColor?: string;
  style?: any;
};

// A proper system icon (SF Symbol on iOS, Material Symbol on Android).
// `color` is the light-mode tint; `darkColor` (when given) is the dark-mode one.
export function AppIcon({ name, glyph, size = 24, color, darkColor, style }: IconProps) {
  const tint = useIconTint(color, darkColor);
  if (name) {
    const icon = ICONS[name];
    return (
      <SymbolView
        name={{ ios: icon.ios, android: icon.android, web: icon.android }}
        size={size}
        tintColor={tint}
        fallback={<Text style={{ fontSize: size, color: tint }}>{icon.fallback}</Text>}
        style={style}
      />
    );
  }
  return <Text style={[{ fontSize: size, color: tint }, style]}>{glyph}</Text>;
}

// A glyph/icon that pops (springs in) when it first appears and whenever
// `popKey` changes — e.g. when a ✓ appears after ticking a task, or when
// play flips to pause.
export function PopIcon({
  name,
  glyph,
  popKey,
  size = 18,
  color,
  darkColor,
  style,
}: IconProps & { popKey?: string | number | boolean }) {
  const scale = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    scale.setValue(0.5);
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 25, bounciness: 14 }).start();
  }, [popKey, scale]);
  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <AppIcon name={name} glyph={glyph} size={size} color={color} darkColor={darkColor} />
    </Animated.View>
  );
}

// A pressable icon-only button. The icon shrinks to 82% while pressed and
// springs back on release.
export function PressIcon({
  name,
  glyph,
  onPress,
  disabled,
  size = 24,
  color,
  darkColor,
  hitSlop,
  pressableClassName,
  pressableStyle,
  iconStyle,
}: IconProps & {
  onPress?: () => void;
  disabled?: boolean;
  hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
  pressableClassName?: string;
  pressableStyle?: any;
  iconStyle?: any;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={hitSlop}
      className={pressableClassName}
      style={pressableStyle}
      onPressIn={() => {
        Animated.spring(scale, { toValue: 0.78, useNativeDriver: true, speed: 40, bounciness: 8 }).start();
      }}
      onPressOut={() => {
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
      }}
    >
      <Animated.View style={[{ transform: [{ scale }] }, iconStyle]}>
        <AppIcon name={name} glyph={glyph} size={size} color={color} darkColor={darkColor} />
      </Animated.View>
    </Pressable>
  );
}

// A chevron that rotates open/closed — ▼ turns into ▲ (180°) for dropdowns,
// › turns into ▼ (90°) for accordions.
export function AnimatedChevron({
  open,
  name = "chevronDown",
  glyph,
  degrees = 180,
  size = 18,
  color,
  darkColor,
  style,
}: IconProps & { open: boolean; degrees?: number }) {
  const rotation = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(rotation, {
      toValue: open ? 1 : 0,
      duration: 250,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [open, rotation]);
  const rotate = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", `${degrees}deg`],
  });
  return (
    <Animated.View style={[{ transform: [{ rotate }] }, style]}>
      <AppIcon name={name} glyph={glyph} size={size} color={color} darkColor={darkColor} />
    </Animated.View>
  );
}

// Press-scale for an icon inside a bigger button (the button itself is the
// Pressable). Wrap the icon in an Animated.View with `scale` and put
// `onPressIn`/`onPressOut` on the button.
export function usePressScale() {
  const scale = useRef(new Animated.Value(1)).current;
  const onPressIn = () => {
    Animated.spring(scale, { toValue: 0.82, useNativeDriver: true, speed: 40, bounciness: 10 }).start();
  };
  const onPressOut = () => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 8 }).start();
  };
  return { scale, onPressIn, onPressOut };
}
