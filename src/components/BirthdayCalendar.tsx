import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import BottomSheetModal from "./BottomSheetModal";
import { PressIcon } from "./AnimatedGlyph";
import { dayShort, localeFor, type Language } from "../i18n/strings";

// A simple in-app calendar for picking a birthday — no new package.
// Month grid with prev/next month AND prev/next year navigation, so the
// user can jump years back, the selected day highlighted. Tapping a day
// saves it as a local YYYY-MM-DD date and closes the sheet.
function parseISODate(iso: string): { y: number; m: number; d: number } | null {
  const parts = iso.split("-").map((x) => parseInt(x, 10));
  if (parts.length !== 3 || parts.some((x) => Number.isNaN(x))) return null;
  const [y, m, d] = parts;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

function toISODate(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export default function BirthdayCalendar({
  visible,
  selected,
  onClose,
  onSelect,
  lang,
}: {
  visible: boolean;
  selected: string;
  onClose: () => void;
  onSelect: (iso: string) => void;
  lang: Language;
}) {
  const today = new Date();
  const parsed = parseISODate(selected);
  const [viewYear, setViewYear] = useState(parsed?.y ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed ? parsed.m - 1 : today.getMonth());

  // When the sheet opens, jump to the selected birthday (or today).
  useEffect(() => {
    if (!visible) return;
    const p = parseISODate(selected);
    setViewYear(p?.y ?? today.getFullYear());
    setViewMonth(p ? p.m - 1 : today.getMonth());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const monthTitle = new Date(viewYear, viewMonth, 1).toLocaleDateString(localeFor(lang), {
    month: "long",
    year: "numeric",
  });
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  // Monday-first grid: how many blank cells go before the 1st.
  const leadBlanks = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
  const cells: (number | null)[] = [
    ...Array.from({ length: leadBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const sel = parseISODate(selected);
  const isSelected = (day: number) =>
    sel?.y === viewYear && sel?.m === viewMonth + 1 && sel?.d === day;
  const isToday = (day: number) =>
    today.getFullYear() === viewYear && today.getMonth() === viewMonth && today.getDate() === day;

  const stepMonth = (dir: 1 | -1) => {
    let m = viewMonth + dir;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
    if (m > 11) {
      m = 0;
      y += 1;
    }
    setViewMonth(m);
    setViewYear(y);
  };

  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
      <View className="flex-row items-center justify-between mb-2">
        <PressIcon
          name="chevronsLeft"
          onPress={() => setViewYear(viewYear - 1)}
          size={18}
          color="#386641"
          darkColor="#A8BFA5"
          pressableClassName="px-3 py-2"
        />
        <PressIcon
          name="chevronLeft"
          onPress={() => stepMonth(-1)}
          size={18}
          color="#386641"
          darkColor="#A8BFA5"
          pressableClassName="px-3 py-2"
        />
        <Text className="flex-1 text-center text-lg font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3]">
          {monthTitle}
        </Text>
        <PressIcon
          name="chevronRight"
          onPress={() => stepMonth(1)}
          size={18}
          color="#386641"
          darkColor="#A8BFA5"
          pressableClassName="px-3 py-2"
        />
        <PressIcon
          name="chevronsRight"
          onPress={() => setViewYear(viewYear + 1)}
          size={18}
          color="#386641"
          darkColor="#A8BFA5"
          pressableClassName="px-3 py-2"
        />
      </View>
      <View className="flex-row mb-1">
        {weekdays.map((d) => (
          <Text
            key={d}
            className="flex-1 text-center text-sm font-nunito-semibold text-gray-500 dark:text-[#A8BFA5]"
          >
            {dayShort(d, lang)}
          </Text>
        ))}
      </View>
      <View className="flex-row flex-wrap">
        {cells.map((day, i) =>
          day === null ? (
            <View key={`blank-${i}`} className="w-[14.28%] aspect-square" />
          ) : (
            <Pressable
              key={day}
              onPress={() => onSelect(toISODate(viewYear, viewMonth + 1, day))}
              className="w-[14.28%] aspect-square items-center justify-center"
            >
              <View
                className={`w-10 h-10 rounded-full items-center justify-center ${
                  isSelected(day)
                    ? "bg-[#386641] dark:bg-[#A8BFA5]"
                    : isToday(day)
                      ? "border border-[#386641] dark:border-[#A8BFA5]"
                      : ""
                }`}
              >
                <Text
                  className={`text-base ${
                    isSelected(day)
                      ? "text-white dark:text-[#0F1E12] font-nunito-bold"
                      : "text-[#1B2A1D] dark:text-[#F2EDE3]"
                  }`}
                >
                  {day}
                </Text>
              </View>
            </Pressable>
          )
        )}
      </View>
    </BottomSheetModal>
  );
}
