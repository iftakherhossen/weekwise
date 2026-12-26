import { useRef } from "react";
import { PanResponder, Text, View } from "react-native";
import { t, useLanguage } from "../i18n/strings";

interface PrioritySliderProps {
  value: number;
  onChange: (value: number) => void;
}

// Priority level 1-5, custom slider built with PanResponder (no extra
// package). Drag the thumb or tap the track to set the level.
export default function PrioritySlider({ value, onChange }: PrioritySliderProps) {
  const lang = useLanguage();
  const trackWidthRef = useRef(0);
  const valueRef = useRef(value);
  valueRef.current = value;

  const valueFromX = (x: number): number => {
    const w = trackWidthRef.current;
    if (w <= 0) return valueRef.current;
    const ratio = Math.min(1, Math.max(0, x / w));
    return Math.min(5, Math.max(1, Math.round(1 + ratio * 4)));
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => onChange(valueFromX(evt.nativeEvent.locationX)),
      onPanResponderMove: (evt) => onChange(valueFromX(evt.nativeEvent.locationX)),
    })
  ).current;

  const levelWord =
    value <= 2 ? t(lang, "low") : value === 3 ? t(lang, "medium") : t(lang, "high");
  const fillPct = `${((value - 1) / 4) * 100}%`;

  return (
    <View className="mt-2">
      <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF] mb-1 px-1">
        {t(lang, "priority")}: {value} ({levelWord})
      </Text>
      <View
        {...responder.panHandlers}
        onLayout={(e) => {
          trackWidthRef.current = e.nativeEvent.layout.width;
        }}
        className="h-10 justify-center"
      >
        <View className="relative h-2">
          <View className="absolute inset-0 bg-[#A7C957] dark:bg-[#6A994E] rounded-full" />
          <View
            style={{ width: fillPct }}
            className="absolute left-0 top-0 bottom-0 bg-[#386641] dark:bg-[#A7C957] rounded-full"
          />
        </View>
        <View
          style={{ left: fillPct, top: 8 }}
          className="absolute w-6 h-6 -ml-3 bg-[#386641] dark:bg-[#A7C957] rounded-full border-2 border-white dark:border-[#1B2A1D]"
        />
      </View>
      <View className="flex-row justify-between px-1">
        <Text className="text-xs text-gray-500 dark:text-[#A7C957]">1 {t(lang, "low")}</Text>
        <Text className="text-xs text-gray-500 dark:text-[#A7C957]">3 {t(lang, "medium")}</Text>
        <Text className="text-xs text-gray-500 dark:text-[#A7C957]">5 {t(lang, "high")}</Text>
      </View>
    </View>
  );
}
