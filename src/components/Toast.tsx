import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PopIcon } from "./AnimatedGlyph";

export type ToastType = "success" | "error";

interface ToastData {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastApi {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastApi>({ showToast: () => {} });

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

// A small banner at the bottom of the screen, above the tab bar, that
// confirms an action ("Profile updated") or reports a failure. It fades
// and slides in, auto-dismisses after about 3 seconds, and can be tapped
// to dismiss early. Mounted once at the root so any screen can show it.
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(16)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const hide = useCallback(
    (id?: number) => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
        Animated.timing(slide, { toValue: 16, duration: 200, useNativeDriver: true }),
      ]).start(() => {
        // Only clear if this is still the toast being hidden — a newer
        // toast shown mid-fade must not be wiped by the old one's timer.
        setToast((prev) => (id === undefined || prev?.id === id ? null : prev));
      });
    },
    [opacity, slide]
  );

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      if (timer.current) clearTimeout(timer.current);
      const id = Date.now();
      setToast({ id, message, type });
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(slide, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start();
      timer.current = setTimeout(() => hide(id), 3000);
    },
    [hide, opacity, slide]
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      <View style={{ flex: 1 }}>
        {children}
        {toast ? (
          <Animated.View
            style={{
              position: "absolute",
              left: 16,
              right: 16,
              bottom: insets.bottom + 80,
              opacity,
              transform: [{ translateY: slide }],
              zIndex: 999,
            }}
            pointerEvents="box-none"
          >
            <Pressable
              onPress={() => hide(toast.id)}
              className={`flex-row items-center rounded-2xl px-4 py-3 shadow-lg ${
                toast.type === "success" ? "bg-[#386641]" : "bg-[#B3261E]"
              }`}
            >
              <PopIcon
                glyph={toast.type === "success" ? "✓" : "!"}
                popKey={toast.id}
                size={18}
                color="#FFFFFF"
                style={{ marginRight: 8 }}
              />
              <Text className="text-white text-base flex-1" numberOfLines={2}>
                {toast.message}
              </Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}
