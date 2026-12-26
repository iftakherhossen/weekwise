import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomSheetModal from "../components/BottomSheetModal";
import { PressIcon } from "../components/AnimatedGlyph";
import { useToast } from "../components/Toast";
import { getLanguage, listDisplayName, t, useLanguage } from "../i18n/strings";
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
  const [listModalOpen, setListModalOpen] = useState(false);
  const [optionsList, setOptionsList] = useState<ListDef | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  // Guards so the rename confirmation dialog never fires twice (submit +
  // blur) and never re-fires when the TextInput unmounts after saving.
  const renameConfirmOpen = useRef(false);
  const renameDoneRef = useRef(false);
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  const lang = useLanguage();
  const { showToast } = useToast();

  // Load saved lists once when the screen first opens.
  useEffect(() => {
    (async () => {
      const saved = await loadLists();
      if (saved) setLists(saved);
      setLoaded(true);
    })();
  }, []);

  // Save lists on the phone every time they change (after the first load).
  // A failed save is reported with an error toast.
  useEffect(() => {
    if (loaded) {
      saveLists(lists).then((ok) => {
        if (!ok) showToast(t(getLanguage(), "saveFailed"), "error");
      });
    }
  }, [lists, loaded]);

  const toggleVisible = (id: string) => {
    setLists((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  };

  const moveList = (id: string, dir: -1 | 1) => {
    setLists((prev) => {
      const i = prev.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  // Flips a list's kind between Week tasks and Dated. The list's tasks
  // stay as they are — titles and any day/time data are kept.
  const toggleKind = (id: string) => {
    setLists((prev) =>
      prev.map((l) => (l.id === id ? { ...l, kind: l.kind === "dated" ? "week" : "dated" } : l))
    );
  };

  const moveToTop = (id: string) => {
    setLists((prev) => {
      const i = prev.findIndex((l) => l.id === id);
      if (i <= 0) return prev;
      const next = [...prev];
      const [list] = next.splice(i, 1);
      next.unshift(list);
      return next;
    });
  };

  const moveToBottom = (id: string) => {
    setLists((prev) => {
      const i = prev.findIndex((l) => l.id === id);
      if (i < 0 || i === prev.length - 1) return prev;
      const next = [...prev];
      const [list] = next.splice(i, 1);
      next.push(list);
      return next;
    });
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
    setListModalOpen(false);
    showToast(t(lang, "listAdded"), "success");
  };

  const startRename = (list: ListDef) => {
    renameDoneRef.current = false;
    setEditingId(list.id);
    // Start from the name the user actually sees (the translated name for a
    // built-in list, the custom name otherwise).
    setEditText(listDisplayName(list, lang));
  };

  // Submitting a new name asks first: "This list will be changed. Tap
  // Confirm to save, or Cancel to go back." Cancel leaves the rename form
  // open so the user can keep editing. An empty or unchanged name just
  // closes the form with no dialog.
  const requestCommitRename = () => {
    if (!editingId) return;
    if (renameConfirmOpen.current || renameDoneRef.current) return;
    const name = editText.trim();
    const list = lists.find((l) => l.id === editingId);
    if (!list) {
      setEditingId(null);
      return;
    }
    if (!name || name === listDisplayName(list, lang)) {
      setEditingId(null);
      return;
    }
    renameConfirmOpen.current = true;
    Alert.alert(
      t(lang, "updateConfirm").replace("{item}", t(lang, "itemList")),
      undefined,
      [
        {
          text: t(lang, "cancel"),
          style: "cancel",
          onPress: () => {
            renameConfirmOpen.current = false;
          },
        },
        {
          text: t(lang, "confirm"),
          onPress: () => {
            renameDoneRef.current = true;
            renameConfirmOpen.current = false;
            // Renaming a built-in list stores the new text as its name and
            // marks it as no longer built-in, so listDisplayName returns
            // the custom name instead of the translated default — the new
            // name sticks, including on the home page.
            setLists((prev) =>
              prev.map((l) => (l.id === editingId ? { ...l, name, builtin: false } : l))
            );
            setEditingId(null);
            showToast(t(lang, "listRenamed"), "success");
          },
        },
      ]
    );
  };

  const deleteList = (list: ListDef) => {
    Alert.alert(t(lang, "deleteListTitle"), t(lang, "deleteListBody").replace("{name}", listDisplayName(list, lang)), [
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

  // Tapping a row's ⋮ opens the options sheet for that list.
  const openListOptions = (list: ListDef) => {
    setOptionsList(list);
    setOptionsOpen(true);
  };

  // Rename asks first: "Do you want to continue?" Continue opens the
  // rename form; Cancel just closes the options sheet.
  const renameFromOptions = (list: ListDef) => {
    setOptionsOpen(false);
    Alert.alert(t(lang, "editWarning"), undefined, [
      { text: t(lang, "cancel"), style: "cancel" },
      { text: t(lang, "continue"), onPress: () => startRename(list) },
    ]);
  };

  // The row whose options sheet is open gets the theme's selected color, so
  // the user can see which list the open menu belongs to. When the sheet
  // closes the row goes back to its normal background.
  const rowClassFor = (list: ListDef) =>
    optionsOpen && optionsList?.id === list.id
      ? "flex-row items-center bg-[#A7C957] dark:bg-[#6A994E] dark:border dark:border-[#A7C957] rounded-2xl px-4 py-3 mb-2"
      : "flex-row items-center bg-white dark:bg-[#386641] dark:border dark:border-[#6A994E] rounded-2xl px-4 py-3 mb-2";

  const optionsIndex = optionsList ? lists.findIndex((l) => l.id === optionsList.id) : -1;

  return (
    <View
      className="flex-1 bg-[#F2E8CF] dark:bg-[#1B2A1D]"
      style={{ paddingTop: Math.max(48, insets.top + 12) }}
    >
      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: 100 }}
        removeClippedSubviews
      >
      <Text className="text-2xl font-bold text-[#1B2A1D] dark:text-[#F2E8CF]">{t(lang, "listsTitle")}</Text>
      <Text className="text-gray-500 dark:text-[#A7C957] mb-4">{t(lang, "listsSubtitle")}</Text>

      <Pressable
        onPress={() => setListModalOpen(true)}
        className="bg-[#386641] dark:bg-[#A7C957] rounded-2xl py-3 items-center mb-4"
      >
        <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "addList")}</Text>
      </Pressable>

      <Text className="text-lg font-semibold text-[#1B2A1D] dark:text-[#F2E8CF] mb-2">{t(lang, "yourLists")}</Text>
      {lists.map((list) => (
        <View key={list.id} className={rowClassFor(list)}>
          {editingId === list.id ? (
            <TextInput
              value={editText}
              onChangeText={setEditText}
              onSubmitEditing={requestCommitRename}
              onBlur={requestCommitRename}
              autoFocus
              placeholderTextColor={colorScheme === "dark" ? "#A7C957" : "#6A994E"}
              className="flex-1 text-base py-1 text-[#1B2A1D] dark:text-[#F2E8CF]"
            />
          ) : (
            <View className="flex-1">
              <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{listDisplayName(list, lang)}</Text>
              <Text className="text-sm text-gray-500 dark:text-[#A7C957]">
                {list.kind === "dated" ? t(lang, "dated") : t(lang, "weekTasks")}
              </Text>
            </View>
          )}
          <PressIcon
            name="more"
            onPress={() => openListOptions(list)}
            size={24}
            color="#1B2A1D"
            darkColor="#F2E8CF"
            hitSlop={8}
            pressableClassName="ml-2 px-2 py-1"
          />
        </View>
      ))}
      </ScrollView>
      <BottomSheetModal visible={listModalOpen} onClose={() => setListModalOpen(false)}>
        <Text className="text-lg font-semibold text-[#1B2A1D] dark:text-[#F2E8CF] mb-3">
          {t(lang, "addList")}
        </Text>
        <TextInput
          value={newName}
          onChangeText={setNewName}
          onSubmitEditing={addList}
          onFocus={() => setNameFocused(true)}
          onBlur={() => setNameFocused(false)}
          placeholder={t(lang, "listNamePlaceholder")}
          placeholderTextColor={colorScheme === "dark" ? "#A7C957" : "#6A994E"}
          className={`bg-white dark:bg-[#386641] rounded-2xl px-4 h-12 text-base border text-[#1B2A1D] dark:text-[#F2E8CF] ${
            nameFocused
              ? "border-[#386641] dark:border-[#A7C957]"
              : "border-[#A7C957] dark:border-[#6A994E]"
          }`}
        />
        <View className="flex-row gap-2 mt-2 mb-4">
          <Pressable
            onPress={() => setNewKind("week")}
            className={`rounded-full px-4 py-2 border ${
              newKind === "week"
                ? "bg-[#386641] dark:bg-[#A7C957] border-[#386641] dark:border-[#A7C957]"
                : "bg-white dark:bg-[#386641] border-[#A7C957] dark:border-[#6A994E]"
            }`}
          >
            <Text
              className={`font-semibold ${
                newKind === "week" ? "text-white dark:text-[#1B2A1D]" : "text-[#1B2A1D] dark:text-[#F2E8CF]"
              }`}
            >
              {t(lang, "weekTasks")}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setNewKind("dated")}
            className={`rounded-full px-4 py-2 border ${
              newKind === "dated"
                ? "bg-[#386641] dark:bg-[#A7C957] border-[#386641] dark:border-[#A7C957]"
                : "bg-white dark:bg-[#386641] border-[#A7C957] dark:border-[#6A994E]"
            }`}
          >
            <Text
              className={`font-semibold ${
                newKind === "dated" ? "text-white dark:text-[#1B2A1D]" : "text-[#1B2A1D] dark:text-[#F2E8CF]"
              }`}
            >
              {t(lang, "dated")}
            </Text>
          </Pressable>
        </View>
        <Pressable
          onPress={addList}
          className="bg-[#386641] dark:bg-[#A7C957] rounded-2xl h-12 items-center justify-center"
        >
          <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "add")}</Text>
        </Pressable>
      </BottomSheetModal>
      <BottomSheetModal visible={optionsOpen} onClose={() => setOptionsOpen(false)}>
        {optionsList ? (
          <View>
            <Pressable
              onPress={() => renameFromOptions(optionsList)}
              className="bg-[#386641] dark:bg-[#A7C957] rounded-2xl py-3 items-center mb-2"
            >
              <Text className="text-white dark:text-[#1B2A1D] font-semibold">{t(lang, "rename")}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const l = optionsList;
                setOptionsOpen(false);
                toggleVisible(l.id);
              }}
              className="bg-white dark:bg-[#386641] rounded-2xl py-3 items-center mb-2 border border-[#A7C957] dark:border-[#6A994E]"
            >
              <Text className="text-[#1B2A1D] dark:text-[#F2E8CF] font-semibold">
                {optionsList.visible ? t(lang, "turnOff") : t(lang, "turnOn")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const l = optionsList;
                setOptionsOpen(false);
                moveList(l.id, -1);
              }}
              disabled={optionsIndex === 0}
              className={`rounded-2xl py-3 items-center mb-2 border border-[#A7C957] dark:border-[#6A994E] bg-white dark:bg-[#386641] ${optionsIndex === 0 ? "opacity-40" : ""}`}
            >
              <Text className="text-[#1B2A1D] dark:text-[#F2E8CF] font-semibold">{t(lang, "moveUp")}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const l = optionsList;
                setOptionsOpen(false);
                moveList(l.id, 1);
              }}
              disabled={optionsIndex === lists.length - 1}
              className={`rounded-2xl py-3 items-center mb-2 border border-[#A7C957] dark:border-[#6A994E] bg-white dark:bg-[#386641] ${optionsIndex === lists.length - 1 ? "opacity-40" : ""}`}
            >
              <Text className="text-[#1B2A1D] dark:text-[#F2E8CF] font-semibold">{t(lang, "moveDown")}</Text>
            </Pressable>
            {optionsIndex !== 0 ? (
              <Pressable
                onPress={() => {
                  const l = optionsList;
                  setOptionsOpen(false);
                  moveToTop(l.id);
                }}
                className="bg-white dark:bg-[#386641] rounded-2xl py-3 items-center mb-2 border border-[#A7C957] dark:border-[#6A994E]"
              >
                <Text className="text-[#1B2A1D] dark:text-[#F2E8CF] font-semibold">{t(lang, "moveToTop")}</Text>
              </Pressable>
            ) : null}
            {optionsIndex !== lists.length - 1 ? (
              <Pressable
                onPress={() => {
                  const l = optionsList;
                  setOptionsOpen(false);
                  moveToBottom(l.id);
                }}
                className="bg-white dark:bg-[#386641] rounded-2xl py-3 items-center mb-2 border border-[#A7C957] dark:border-[#6A994E]"
              >
                <Text className="text-[#1B2A1D] dark:text-[#F2E8CF] font-semibold">{t(lang, "moveToBottom")}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => {
                const l = optionsList;
                setOptionsOpen(false);
                toggleKind(l.id);
              }}
              className="bg-white dark:bg-[#386641] rounded-2xl py-3 items-center mb-2 border border-[#A7C957] dark:border-[#6A994E]"
            >
              <Text className="text-[#1B2A1D] dark:text-[#F2E8CF] font-semibold">
                {optionsList.kind === "dated" ? t(lang, "changeToWeekTasks") : t(lang, "changeToDated")}
              </Text>
            </Pressable>
            {lists.length > 1 ? (
              <Pressable
                onPress={() => {
                  const l = optionsList;
                  setOptionsOpen(false);
                  deleteList(l);
                }}
                className="bg-white dark:bg-[#386641] rounded-2xl py-3 items-center border border-[#A7C957] dark:border-[#6A994E]"
              >
                <Text className="text-red-500 dark:text-red-400 font-semibold">{t(lang, "delete")}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </BottomSheetModal>
    </View>
  );
}
