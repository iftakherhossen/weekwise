import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, View } from "react-native";
import type { ReactNode } from "react";
import { useResponsive } from "../utils/responsive";

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  // Kept for compatibility: sheets with dropdown menus used to get a
  // fixed tall height so the menus had room to open. Every sheet now
  // sizes to its content instead, so there is no extra blank space;
  // the menus have their own fixed height and scroll inside it.
  hasDropdown?: boolean;
  // Optional fixed content rendered above the ScrollView, outside it, so
  // it never scrolls away: the search sheet passes its input + filters
  // here, and only the results scroll. It renders with a high zIndex so
  // dropdown menus inside it open over the scrolling results.
  header?: ReactNode;
  // Optional fixed content rendered below the ScrollView, outside it, so
  // it always stays visible at the bottom of the sheet: the task detail
  // modal passes its done/undone button here.
  footer?: ReactNode;
}

// A bottom sheet used for every pop-up in the app. The sheet slides up
// from the bottom and sizes to its content (capped at 85% of the
// screen, tall content scrolls inside), so there is no extra blank
// space at the bottom of any sheet. The rest of the screen is dimmed
// at 70% opacity. Tapping the dimmed area closes it — there is no
// close button. The green line at the top is a drag handle: swipe it
// down (more than 50px) or tap it to close. The content supplies its own
// heading. On iOS the sheet is pushed up above the keyboard when it
// opens, so the fields and the footer button stay visible and reachable.
export default function BottomSheetModal({ visible, onClose, children, hasDropdown, header, footer }: BottomSheetModalProps) {
  // Live window height (useWindowDimensions via useResponsive), so the
  // sheet re-sizes when the screen changes — rotate, fold/unfold,
  // split-screen — instead of keeping a stale one-time Dimensions.get.
  const resp = useResponsive();
  const screenHeight = resp.height;
  // Fit-content mode: a ScrollView has no intrinsic height in React
  // Native layout, so a sheet whose height comes from its content would
  // collapse to 0 (that is why the Lists modal showed 0 height). Measure
  // the content's natural height and give the sheet that explicit height,
  // capped at 85% of the screen; tall content then scrolls inside it.
  const [contentHeight, setContentHeight] = useState(0);
  // Height of the fixed header, measured so fit-content mode can include
  // it in the sheet height (the header sits outside the ScrollView, so
  // the content measurement does not see it).
  const [headerHeight, setHeaderHeight] = useState(0);
  // Same for the fixed footer below the ScrollView.
  const [footerHeight, setFooterHeight] = useState(0);
  const fitHeight = Math.min(contentHeight + headerHeight + footerHeight + 64, screenHeight * 0.85);
  // Fresh measure each time the sheet opens.
  useEffect(() => {
    if (!visible) {
      setContentHeight(0);
      setHeaderHeight(0);
      setFooterHeight(0);
    }
  }, [visible]);
  // The PanResponder is created once; keep the latest onClose in a ref so
  // the swipe/tap handler never calls a stale one.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const handlePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderRelease: (_, gesture) => {
        // A downward swipe of more than 50px, or a plain tap on the handle,
        // closes the sheet.
        if (gesture.dy > 50 || (Math.abs(gesture.dy) < 10 && Math.abs(gesture.dx) < 10)) {
          onCloseRef.current();
        }
      },
    })
  ).current;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <View className="flex-1 justify-end">
        <Pressable
          onPress={onClose}
          className="absolute inset-0"
          style={{ backgroundColor: "rgba(0,0,0,0.7)" }}
        />
        <View
          style={{ height: Math.max(fitHeight, 64), maxHeight: screenHeight * 0.85, ...resp.sheetStyle }}
          className="bg-[#FAF7EC] dark:bg-[#1C3320] rounded-t-3xl px-4 pt-3 pb-6"
        >
          <View {...handlePan.panHandlers} className="items-center pt-1 pb-3">
            <View className="w-10 h-1.5 rounded-full bg-[#A7C957] dark:bg-[#2A4A2C]" />
          </View>
          {header ? (
            <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)} style={{ zIndex: 10 }}>
              {header}
            </View>
          ) : null}
          <ScrollView
            // The sheet always has a definite height now (measured
            // content height), so the ScrollView fills it with flex: 1
            // and scrolls inside it. The inner View measures the
            // content's natural height so the sheet can size to it.
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            removeClippedSubviews
          >
            <View onLayout={(e) => setContentHeight(e.nativeEvent.layout.height)}>
              {children}
            </View>
          </ScrollView>
          {footer ? (
            <View onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)} className="pt-3">
              {footer}
            </View>
          ) : null}
        </View>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
