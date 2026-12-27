import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import BottomSheetModal from "./BottomSheetModal";
import { PopIcon } from "./AnimatedGlyph";
import { t, useLanguage } from "../i18n/strings";
import { COUNTRIES, type Country } from "../data/countries";

// One country row: radio circle + name, with an optional "Suggested"
// tag. Used for the suggested row at the top and for every list row.
function CountryRow({
  country,
  isSelected,
  onSelect,
  suggestedLabel,
}: {
  country: Country;
  isSelected: boolean;
  onSelect: (code: string) => void;
  suggestedLabel?: string;
}) {
  return (
    <Pressable
      onPress={() => onSelect(country.code)}
      className="flex-row items-center px-4 py-3 border-b border-gray-100 dark:border-[#2A4A2C]"
    >
      <View
        className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
          isSelected
            ? "bg-[#386641] border-[#386641] dark:bg-[#A8BFA5] dark:border-[#A8BFA5]"
            : "border-[#A7C957]"
        }`}
      >
        {isSelected ? (
          <PopIcon name="check" popKey={isSelected} size={12} color="#FFFFFF" darkColor="#0F1E12" />
        ) : null}
      </View>
      <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2EDE3]">
        {country.name}
      </Text>
      {suggestedLabel ? (
        <View className="rounded-full bg-[#A7C957] dark:bg-[#2A4A2C] px-2 py-0.5 ml-2">
          <Text className="text-xs font-nunito-semibold text-[#1B2A1D] dark:text-[#F2EDE3]">
            {suggestedLabel}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// A country picker in a bottom sheet: a search field pinned at the top
// (via the sheet's fixed header, so it never scrolls away while typing)
// and the country list below it. The list holds every country except
// Israel — see src/data/countries.ts.
//
// suggestedCode (onboarding only) puts one country at the top of the
// list with a "Suggested" tag, so the user can just tap it. It only
// shows while nothing is typed — a search filters the whole list
// instead. With no suggestion the picker is unchanged (Settings).
export default function CountryPicker({
  visible,
  selected,
  suggestedCode,
  onClose,
  onSelect,
}: {
  visible: boolean;
  selected: string;
  suggestedCode?: string | null;
  onClose: () => void;
  onSelect: (code: string) => void;
}) {
  const lang = useLanguage();
  const { colorScheme } = useColorScheme();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  // Fresh search each time the picker opens.
  useEffect(() => {
    if (visible) setQuery("");
  }, [visible]);

  const q = query.trim().toLowerCase();
  // The suggested country, if one was provided and it is in the list.
  // When it is shown it is left out of the list below, so it appears
  // once, at the top.
  const suggested =
    !q && suggestedCode ? COUNTRIES.find((c) => c.code === suggestedCode) ?? null : null;
  const shown = q
    ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(q))
    : suggested
      ? COUNTRIES.filter((c) => c.code !== suggested.code)
      : COUNTRIES;

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      hasDropdown
      header={
        <View>
          <Text className="text-lg font-nunito-bold text-[#1B2A1D] dark:text-[#F2EDE3] mb-3">
            {t(lang, "country")}
          </Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            autoFocus
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={t(lang, "selectCountry")}
            placeholderTextColor={colorScheme === "dark" ? "#A8BFA5" : "#6A994E"}
            className={`bg-[#F2E8CF] dark:bg-[#0F1E12] rounded-2xl px-4 py-3 text-base border text-[#1B2A1D] dark:text-[#F2EDE3] ${
              focused ? "border-[#386641] dark:border-[#A8BFA5]" : "border-[#A7C957] dark:border-[#2A4A2C]"
            }`}
          />
        </View>
      }
    >
      <View className="mt-2">
        {suggested ? (
          <CountryRow
            country={suggested}
            isSelected={suggested.code === selected}
            onSelect={onSelect}
            suggestedLabel={t(lang, "suggested")}
          />
        ) : null}
        {shown.length === 0 ? (
          <Text className="text-sm text-gray-500 dark:text-[#A8BFA5] text-center mt-2">
            {t(lang, "noMatch").replace("{query}", query)}
          </Text>
        ) : (
          shown.map((country) => (
            <CountryRow
              key={country.code}
              country={country}
              isSelected={country.code === selected}
              onSelect={onSelect}
            />
          ))
        )}
      </View>
    </BottomSheetModal>
  );
}
