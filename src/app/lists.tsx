import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import { listDisplayName, t, useLanguage } from "../i18n/strings";
import { DEFAULT_LISTS, loadLists, saveLists } from "../storage/lists";
import { loadTasks, saveTasks } from "../storage/tasks";
import type { ListDef } from "../types";

export default function ListsScreen() {
  const [lists, setLists] = useState<ListDef[]>(DEFAULT_LISTS);
  const [loaded, setLoaded] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<"week" | "dated">("week");
  const [nameFocused, setNameFocused] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const { colorScheme } = useColorScheme();
  const lang = useLanguage();

  // Load saved lists once when the screen first opens.
  useEffect(() => {
    (async () => {
      const saved = await loadLists();
      if (saved) setLists(saved);
      setLoaded(true);
    })();
  }, []);

  // Save lists on the phone every time they change (after the first load).
  useEffect(() => {
    if (loaded) saveLists(lists);
  }, [lists, loaded]);

  const toggleVisible = (id: string) => {
    setLists((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  };

  const addList = () => {
    const name = newName.trim();
    if (!name) return;
    const list: ListDef = {
      id: `custom-${Date.now()}`,
      name,
      kind: newKind,
      builtin: false,
      visible: true,
    };
    setLists((prev) => [...prev, list]);
    setNewName("");
  };

  const startRename = (list: ListDef) => {
    setEditingId(list.id);
    setEditText(list.name);
  };

  const commitRename = () => {
    const name = editText.trim();
    if (editingId && name) {
      setLists((prev) => prev.map((l) => (l.id === editingId ? { ...l, name } : l)));
    }
    setEditingId(null);
  };

  const deleteList = (list: ListDef) => {
    Alert.alert(t(lang, "deleteListTitle"), t(lang, "deleteListBody").replace("{name}", list.name), [
      { text: t(lang, "cancel"), style: "cancel" },
      {
        text: t(lang, "delete"),
        style: "destructive",
        onPress: async () => {
          setLists((prev) => prev.filter((l) => l.id !== list.id));
          const savedTasks = await loadTasks();
          if (savedTasks) {
            await saveTasks(savedTasks.filter((t) => t.list !== list.id));
          }
        },
      },
    ]);
  };

  const builtins = lists.filter((l) => l.builtin);
  const customs = lists.filter((l) => !l.builtin);

  const rowClass =
    "flex-row items-center bg-white dark:bg-[#0F3D2E] dark:border dark:border-[#3A5A40] rounded-2xl px-4 py-3 mb-2";

  const visibilitySwitch = (list: ListDef) => (
    <Switch
      value={list.visible}
      onValueChange={() => toggleVisible(list.id)}
      trackColor={{ false: "#8FAE7A", true: "#0F3D2E" }}
      thumbColor="#EDEDE9"
      ios_backgroundColor="#8FAE7A"
    />
  );

  return (
    <ScrollView
      className="flex-1 bg-[#EDEDE9] dark:bg-[#2B2D42] px-4 pt-12"
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      <Text className="text-2xl font-bold text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "listsTitle")}</Text>
      <Text className="text-gray-500 dark:text-[#8FAE7A] mb-4">{t(lang, "listsSubtitle")}</Text>

      <Text className="text-lg font-semibold mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">{t(lang, "yourLists")}</Text>
      {builtins.map((list) => (
        <View key={list.id} className={rowClass}>
          <View className="flex-1">
            <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{listDisplayName(list, lang)}</Text>
            <Text className="text-sm text-gray-500 dark:text-[#8FAE7A]">
              {list.kind === "dated" ? t(lang, "dated") : t(lang, "weekTasks")}
            </Text>
          </View>
          {visibilitySwitch(list)}
        </View>
      ))}

      {customs.map((list) => (
        <View key={list.id} className={rowClass}>
          {editingId === list.id ? (
            <TextInput
              value={editText}
              onChangeText={setEditText}
              onSubmitEditing={commitRename}
              onBlur={commitRename}
              autoFocus
              placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
              className="flex-1 text-base py-1 text-[#2B2D42] dark:text-[#EDEDE9]"
            />
          ) : (
            <Pressable className="flex-1" onPress={() => startRename(list)}>
              <Text className="text-base text-[#2B2D42] dark:text-[#EDEDE9]">{list.name}</Text>
              <Text className="text-sm text-gray-500 dark:text-[#8FAE7A]">
                {list.kind === "dated" ? t(lang, "dated") : t(lang, "weekTasks")} • {t(lang, "tapToRename")}
              </Text>
            </Pressable>
          )}
          {visibilitySwitch(list)}
          <Pressable onPress={() => deleteList(list)} className="ml-2 px-2 py-1">
            <Text className="text-lg text-[#8FAE7A]">✕</Text>
          </Pressable>
        </View>
      ))}

      <Text className="text-lg font-semibold mt-4 mb-2 text-[#2B2D42] dark:text-[#EDEDE9]">
        {t(lang, "addList")}
      </Text>
      <View
        className={`flex-row items-center bg-white dark:bg-[#0F3D2E] rounded-2xl px-4 h-12 border ${
          nameFocused
            ? "border-[#0F3D2E] dark:border-[#8FAE7A]"
            : "border-[#8FAE7A] dark:border-[#3A5A40]"
        }`}
      >
        <TextInput
          value={newName}
          onChangeText={setNewName}
          onSubmitEditing={addList}
          onFocus={() => setNameFocused(true)}
          onBlur={() => setNameFocused(false)}
          placeholder={t(lang, "listNamePlaceholder")}
          placeholderTextColor={colorScheme === "dark" ? "#8FAE7A" : "#3A5A40"}
          className="flex-1 text-base py-2 text-[#2B2D42] dark:text-[#EDEDE9]"
        />
        <Pressable
          onPress={addList}
          className="bg-[#0F3D2E] dark:bg-[#8FAE7A] rounded-full px-4 py-2 ml-2"
        >
          <Text className="text-white dark:text-[#2B2D42] font-semibold">{t(lang, "add")}</Text>
        </Pressable>
      </View>
      <View className="flex-row gap-2 mt-2">
        <Pressable
          onPress={() => setNewKind("week")}
          className={`rounded-full px-4 py-2 border ${
            newKind === "week"
              ? "bg-[#0F3D2E] dark:bg-[#8FAE7A] border-[#0F3D2E] dark:border-[#8FAE7A]"
              : "bg-white dark:bg-[#0F3D2E] border-[#8FAE7A] dark:border-[#3A5A40]"
          }`}
        >
          <Text
            className={`font-semibold ${
              newKind === "week" ? "text-white dark:text-[#2B2D42]" : "text-[#2B2D42] dark:text-[#EDEDE9]"
            }`}
          >
            {t(lang, "weekTasks")}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setNewKind("dated")}
          className={`rounded-full px-4 py-2 border ${
            newKind === "dated"
              ? "bg-[#0F3D2E] dark:bg-[#8FAE7A] border-[#0F3D2E] dark:border-[#8FAE7A]"
              : "bg-white dark:bg-[#0F3D2E] border-[#8FAE7A] dark:border-[#3A5A40]"
          }`}
        >
          <Text
            className={`font-semibold ${
              newKind === "dated" ? "text-white dark:text-[#2B2D42]" : "text-[#2B2D42] dark:text-[#EDEDE9]"
            }`}
          >
            {t(lang, "dated")}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
