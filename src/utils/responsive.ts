// Responsive helpers for every screen size — small phones, phones, tablets
// and foldables (Galaxy Z Fold / Z Flip, Surface Duo).
//
// Everything here reads from `useWindowDimensions`, React Native's
// built-in hook, which re-renders the screen whenever the window size
// changes — so folding/unfolding a Fold, rotating the phone, split-screen
// and the Duo hinge all re-layout live. Never use a one-time
// `Dimensions.get` for layout values; it goes stale when the screen
// changes size.

import { useWindowDimensions } from "react-native";
import { MaxContentWidth } from "../constants/theme";

// Breakpoints (window width in dp):
// - small phone: < 360 — iPhone SE (1st gen), Galaxy Z Flip folded,
//   narrow split-screen
// - phone: 360–767 — most phones, Galaxy Z Fold folded
// - tablet: >= 768 — iPad, Galaxy Z Fold unfolded, Surface Duo spanned
// - large tablet: >= 1024 — iPad Pro, large Android tablets
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isSmallPhone = width < 360;
  const isPhone = width >= 360 && width < 768;
  const isTablet = width >= 768;
  const isLargeTablet = width >= 1024;

  // Content column: full width on phones, capped and centred on tablets
  // so the content doesn't stretch edge-to-edge on a wide screen.
  const contentStyle = {
    width: "100%" as const,
    maxWidth: MaxContentWidth,
    alignSelf: "center" as const,
  };

  // Side padding for the scrollable screens: tighter on very small
  // phones, roomier on tablets.
  const padClass = isSmallPhone ? "px-3" : isTablet ? "px-6" : "px-4";

  // Title / greeting sizes: a touch smaller on very small phones,
  // larger on tablets.
  const greetingClass = isSmallPhone
    ? "text-2xl"
    : isLargeTablet
      ? "text-4xl"
      : "text-3xl";
  const titleClass = isSmallPhone ? "text-xl" : isTablet ? "text-3xl" : "text-2xl";

  // Focus timer ring: scales with the screen width so it never overflows
  // a small phone and doesn't look tiny on a tablet.
  const ringSize = isLargeTablet
    ? 340
    : isTablet
      ? 320
      : Math.min(280, Math.round(width * 0.72));
  // The timer digits scale with the ring (roughly a quarter of its diameter).
  const ringFontSize = Math.round(ringSize * 0.26);

  // Bottom sheet width on tablets: capped and centred instead of
  // full-width.
  const sheetStyle = {
    width: "100%" as const,
    maxWidth: 640,
    alignSelf: "center" as const,
  };

  return {
    width,
    height,
    isSmallPhone,
    isPhone,
    isTablet,
    isLargeTablet,
    contentStyle,
    padClass,
    greetingClass,
    titleClass,
    ringSize,
    ringFontSize,
    sheetStyle,
  };
}
