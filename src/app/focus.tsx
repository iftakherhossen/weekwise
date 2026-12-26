import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Pressable, ScrollView, Text, TextInput, Vibration, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

import type { FocusTrack } from "../data/focusTracks";
import { t, useLanguage } from "../i18n/strings";
import { fetchFocusTracks, getPixabayApiKey } from "../utils/focusMusic";
import { dismissTimerNotification, notifyTimerFinished } from "../utils/notifications";
import { AnimatedChevron, AppIcon, PopIcon, PressIcon, usePressScale } from "../components/AnimatedGlyph";

// Timer modes — Regular Timer is the normal single countdown; the others
// are technique-based (Pomodoro, 52/17, 90/20, 50/10) or Flowtime, which
// counts up until the user takes a break.
type TimerMode = "regular" | "pomodoro" | "52-17" | "90-20" | "50-10" | "flowtime";

const MODE_CONFIGS: Record<
  Exclude<TimerMode, "regular" | "flowtime">,
  { work: number; break: number; longBreak?: number }
> = {
  pomodoro: { work: 25, break: 5, longBreak: 15 },
  "52-17": { work: 52, break: 17 },
  "90-20": { work: 90, break: 20 },
  "50-10": { work: 50, break: 10 },
};

const POMODORO_ROUNDS = 4;

const PRESET_MINUTES = [5, 10, 15, 25, 30, 45, 60];
const DEFAULT_MINUTES = 25;
const MAX_CUSTOM_MINUTES = 180;
// Flowtime break: elapsed work minutes / 5, at least 5 and at most 20.
const FLOW_BREAK_MIN = 5;
const FLOW_BREAK_MAX = 20;

function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

// Big centred timer ring, Clock-app style. Plain React Native Views only
// (no react-native-svg): the ring is a track circle, two clipped
// semicircles that rotate to fill the remaining arc, and an inner circle
// that leaves only the ring visible. The ring depletes clockwise from the
// top as the timer counts down.
const RING_SIZE = 280;
const RING_STROKE = 12;

function TimerRing({ progress, children }: { progress: number; children: ReactNode }) {
  const angle = Math.max(0, Math.min(1, progress)) * 360;
  const rightAngle = Math.min(angle, 180) - 180;
  const leftAngle = Math.max(angle, 180) - 360;
  const half = RING_SIZE / 2;
  const inner = RING_SIZE - RING_STROKE * 2;
  return (
    <View className="relative" style={{ width: RING_SIZE, height: RING_SIZE }}>
      {/* Track — full circle behind the progress. */}
      <View
        className="absolute rounded-full bg-[#E5D9B8] dark:bg-[#2A3D2C]"
        style={{ width: RING_SIZE, height: RING_SIZE }}
      />
      {/* Right half of the progress arc. */}
      <View className="absolute overflow-hidden" style={{ left: half, top: 0, width: half, height: RING_SIZE }}>
        <View
          className="absolute"
          style={{ left: -half, top: 0, width: RING_SIZE, height: RING_SIZE, transform: [{ rotate: `${rightAngle}deg` }] }}
        >
          <View
            className="absolute bg-[#386641] dark:bg-[#A7C957]"
            style={{ left: half, top: 0, width: half, height: RING_SIZE, borderTopRightRadius: half, borderBottomRightRadius: half }}
          />
        </View>
      </View>
      {/* Left half of the progress arc. */}
      <View className="absolute overflow-hidden" style={{ left: 0, top: 0, width: half, height: RING_SIZE }}>
        <View
          className="absolute"
          style={{ left: 0, top: 0, width: RING_SIZE, height: RING_SIZE, transform: [{ rotate: `${leftAngle}deg` }] }}
        >
          <View
            className="absolute bg-[#386641] dark:bg-[#A7C957]"
            style={{ left: 0, top: 0, width: half, height: RING_SIZE, borderTopLeftRadius: half, borderBottomLeftRadius: half }}
          />
        </View>
      </View>
      {/* Inner circle — leaves only the ring visible, and holds the time. */}
      <View
        className="absolute rounded-full bg-white dark:bg-[#386641] items-center justify-center"
        style={{ width: inner, height: inner, left: RING_STROKE, top: RING_STROKE }}
      >
        {children}
      </View>
    </View>
  );
}

// A dropdown select, same pattern as the Search modal's dropdowns in
// index.tsx: a button showing "Label: value" and a menu below it.
function ModeDropdown({
  label,
  valueLabel,
  open,
  onToggle,
  options,
  selectedId,
  onSelect,
}: {
  label: string;
  valueLabel: string;
  open: boolean;
  onToggle: () => void;
  options: { id: TimerMode; label: string }[];
  selectedId: TimerMode;
  onSelect: (id: TimerMode) => void;
}) {
  return (
    <View className="relative">
      <Pressable
        onPress={onToggle}
        className="flex-row items-center bg-white dark:bg-[#386641] border border-[#A7C957] dark:border-[#6A994E] rounded-2xl px-4 h-12"
      >
        <Text className="flex-1 text-base text-[#1B2A1D] dark:text-[#F2E8CF]" numberOfLines={1}>
          {label}: {valueLabel}
        </Text>
        <AnimatedChevron open={open} size={16} color="#386641" darkColor="#A7C957" />
      </Pressable>
      {open ? (
        <View className="absolute top-full left-0 right-0 z-50 shadow-lg bg-white dark:bg-[#386641] border border-[#A7C957] dark:border-[#6A994E] rounded-2xl mt-2 overflow-hidden">
          {options.map((option, i) => {
            const isSelected = option.id === selectedId;
            return (
              <Pressable
                key={option.id}
                onPress={() => onSelect(option.id)}
                className={`flex-row items-center px-4 py-3 ${
                  i < options.length - 1 ? "border-b border-gray-100 dark:border-[#6A994E]" : ""
                }`}
              >
                <View
                  className={`w-6 h-6 rounded-full border-2 mr-3 items-center justify-center ${
                    isSelected
                      ? "bg-[#386641] border-[#386641] dark:bg-[#A7C957] dark:border-[#A7C957]"
                      : "border-[#A7C957]"
                  }`}
                >
                  {isSelected ? (
                    <PopIcon name="check" popKey={isSelected} size={12} color="#FFFFFF" darkColor="#1B2A1D" />
                  ) : null}
                </View>
                <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export default function FocusScreen() {
  const lang = useLanguage();
  const insets = useSafeAreaInsets();

  const [mode, setMode] = useState<TimerMode>("regular");
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [phase, setPhase] = useState<"work" | "break">("work");
  const [round, setRound] = useState(1);
  const [flowBreakMinutes, setFlowBreakMinutes] = useState<number | null>(null);

  const [durationMinutes, setDurationMinutes] = useState(DEFAULT_MINUTES);
  const [remainingSeconds, setRemainingSeconds] = useState(DEFAULT_MINUTES * 60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);

  // Press-scale for the timer buttons and the music play button, so the
  // icon inside each button shrinks while it is pressed.
  const primaryPress = usePressScale();
  const resetPress = usePressScale();
  const musicPress = usePressScale();

  // Focus music — tracks come from the Pixabay API (see utils/focusMusic).
  const [tracks, setTracks] = useState<FocusTrack[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState(false);
  const [userPlaying, setUserPlaying] = useState(false);
  const [barWidth, setBarWidth] = useState(0);
  const hasKey = getPixabayApiKey().length > 0;

  // Let focus music play even when the phone is on silent, and keep it
  // playing when the user switches to another tab.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true }).catch(() => {});
  }, []);

  // Load focus tracks from Pixabay when the Focus tab is opened. Without
  // an API key the player stays empty and shows the key message instead.
  // A failed load retries the next time the tab is opened.
  const musicFetchedRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (musicFetchedRef.current) return;
      if (!getPixabayApiKey()) return;
      let cancelled = false;
      setMusicLoading(true);
      setMusicError(false);
      fetchFocusTracks()
        .then((list) => {
          if (cancelled) return;
          setTracks(list);
          setMusicLoading(false);
          musicFetchedRef.current = true;
          if (list.length > 0) setCurrentIndex(0);
        })
        .catch(() => {
          if (cancelled) return;
          setMusicError(true);
          setMusicLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  // Timer-end alert — the custom beeps (assets/sounds/timer-done.wav)
  // played looping via expo-audio, plus a local notification with the
  // phone's notification sound and a repeating vibration. expo-audio is
  // loaded with a dynamic import inside a try/catch, so a missing native
  // module never crashes the page — if the beeps fail, the notification +
  // vibration is the fallback and the alert still works. expo-av is NOT
  // used: its native module isn't in the Expo Go app. The alert stops on
  // Close, Reset, picking a new duration, switching mode, or when the
  // page unmounts.
  const vibrateIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerNotifIdRef = useRef<string | null>(null);
  // expo-audio player for the timer beeps (created dynamically; see below).
  const timerSoundRef = useRef<{ pause: () => void; remove: () => void } | null>(null);

  const stopTimerSound = () => {
    const player = timerSoundRef.current;
    timerSoundRef.current = null;
    if (player) {
      try {
        player.pause();
      } catch {}
      try {
        player.remove();
      } catch {}
    }
  };

  // Play the custom beeps looping until stopped. A failure is silent —
  // the notification + vibration below covers the alert.
  const playTimerSound = async () => {
    try {
      const { createAudioPlayer } = await import("expo-audio");
      const player = createAudioPlayer(require("../../assets/sounds/timer-done.wav"));
      player.loop = true;
      timerSoundRef.current = player;
      player.play();
    } catch {
      // expo-audio not available — the notification + vibration is the fallback.
    }
  };

  const stopTimerAlert = () => {
    stopTimerSound();
    if (vibrateIntervalRef.current) {
      clearInterval(vibrateIntervalRef.current);
      vibrateIntervalRef.current = null;
    }
    Vibration.cancel();
    const id = timerNotifIdRef.current;
    timerNotifIdRef.current = null;
    if (id) {
      dismissTimerNotification(id);
    }
  };

  const startTimerAlert = async () => {
    stopTimerAlert();
    // Custom beeps first (looping until Stop); the notification +
    // vibration run alongside so the alert always works.
    void playTimerSound();
    // Repeating vibration until the user closes the alert.
    Vibration.vibrate();
    vibrateIntervalRef.current = setInterval(() => Vibration.vibrate(), 1000);
    timerNotifIdRef.current = await notifyTimerFinished(lang);
  };

  // Stop the alert if the page unmounts while it is going off.
  useEffect(() => {
    return () => {
      stopTimerAlert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isFlowtimeWork = mode === "flowtime" && phase === "work";

  // Length of the current session in seconds. Flowtime work has no fixed
  // length (it counts up), so it is 0 there.
  const totalSeconds = (() => {
    if (mode === "regular") return durationMinutes * 60;
    if (mode === "flowtime")
      return phase === "break" ? (flowBreakMinutes ?? FLOW_BREAK_MIN) * 60 : 0;
    const cfg = MODE_CONFIGS[mode];
    if (phase === "work") return cfg.work * 60;
    return (
      (mode === "pomodoro" && round === POMODORO_ROUNDS ? (cfg.longBreak ?? cfg.break) : cfg.break) * 60
    );
  })();

  // The timer counts down while this page is open. Flowtime work counts up
  // instead. When a countdown reaches 0 it stops, shows the "Time's up"
  // state and fires the timer alert (notification sound + vibration).
  useEffect(() => {
    if (!running) return;
    if (isFlowtimeWork) {
      const id = setTimeout(() => setElapsedSeconds((s) => s + 1), 1000);
      return () => clearTimeout(id);
    }
    if (remainingSeconds <= 0) {
      setRunning(false);
      setFinished(true);
      startTimerAlert();
      return;
    }
    const id = setTimeout(() => setRemainingSeconds((s) => s - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, remainingSeconds, elapsedSeconds, isFlowtimeWork]);

  const selectDuration = (minutes: number) => {
    stopTimerAlert();
    setRunning(false);
    setFinished(false);
    setDurationMinutes(minutes);
    setRemainingSeconds(minutes * 60);
    setCustomInput("");
  };

  const applyCustomMinutes = () => {
    const n = parseInt(customInput, 10);
    if (!Number.isNaN(n) && n >= 1 && n <= MAX_CUSTOM_MINUTES) {
      selectDuration(n);
    } else {
      setCustomInput("");
    }
  };

  const switchMode = (next: TimerMode) => {
    stopTimerAlert();
    setMode(next);
    setModeMenuOpen(false);
    setRunning(false);
    setFinished(false);
    setPhase("work");
    setRound(1);
    setElapsedSeconds(0);
    setFlowBreakMinutes(null);
    if (next === "regular") {
      setRemainingSeconds(durationMinutes * 60);
    } else if (next === "flowtime") {
      setRemainingSeconds(0);
    } else {
      setRemainingSeconds(MODE_CONFIGS[next].work * 60);
    }
  };

  const toggleTimer = () => {
    if (finished) return;
    if (isFlowtimeWork) {
      setRunning((r) => !r);
      return;
    }
    if (remainingSeconds <= 0) return;
    setRunning((r) => !r);
  };

  const resetTimer = () => {
    stopTimerAlert();
    setRunning(false);
    setFinished(false);
    if (isFlowtimeWork) {
      setElapsedSeconds(0);
    } else {
      setRemainingSeconds(totalSeconds);
    }
  };

  // Close the Time's up alert: stop the notification + vibration and
  // set up the next phase (break after work, work after break), ready for
  // the user to press Start — the next phase never auto-starts.
  const closeFinished = () => {
    stopTimerAlert();
    setRunning(false);
    setFinished(false);
    if (mode === "regular") {
      setRemainingSeconds(durationMinutes * 60);
      return;
    }
    if (mode === "flowtime") {
      if (phase === "break") {
        // Break over — back to work, counting up again.
        setPhase("work");
        setElapsedSeconds(0);
        setFlowBreakMinutes(null);
      }
      return;
    }
    const cfg = MODE_CONFIGS[mode];
    if (phase === "work") {
      setPhase("break");
      const breakMin =
        mode === "pomodoro" && round === POMODORO_ROUNDS ? (cfg.longBreak ?? cfg.break) : cfg.break;
      setRemainingSeconds(breakMin * 60);
    } else {
      setPhase("work");
      setRound((r) => (mode === "pomodoro" ? (r >= POMODORO_ROUNDS ? 1 : r + 1) : r));
      setRemainingSeconds(cfg.work * 60);
    }
  };

  // End a Flowtime work session: the break is the elapsed work minutes / 5,
  // at least 5 and at most 20 minutes. The break is then ready to start.
  const endFlowtimeWork = () => {
    const workMinutes = Math.floor(elapsedSeconds / 60);
    const breakMin = Math.max(
      FLOW_BREAK_MIN,
      Math.min(FLOW_BREAK_MAX, Math.round(workMinutes / 5))
    );
    stopTimerAlert();
    setRunning(false);
    setFinished(false);
    setFlowBreakMinutes(breakMin);
    setPhase("break");
    setRemainingSeconds(breakMin * 60);
    setElapsedSeconds(0);
  };

  const displaySeconds = isFlowtimeWork ? elapsedSeconds : remainingSeconds;
  // Flowtime work counts up, so the ring stays full; countdowns deplete it.
  const progress = isFlowtimeWork ? 1 : totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;

  const primaryLabel = running
    ? t(lang, "pause")
    : isFlowtimeWork
      ? elapsedSeconds > 0
        ? t(lang, "resume")
        : t(lang, "start")
      : remainingSeconds > 0 && remainingSeconds < totalSeconds
        ? t(lang, "resume")
        : t(lang, "start");

  const startDisabled = finished || (!isFlowtimeWork && remainingSeconds <= 0);

  // Mode dropdown options and label.
  const modeLabel = (m: TimerMode): string => {
    if (m === "regular") return t(lang, "regularTimer");
    if (m === "flowtime") return "Flowtime";
    if (m === "pomodoro") return "Pomodoro";
    return m;
  };
  const modeOptions: { id: TimerMode; label: string }[] = (
    ["regular", "pomodoro", "52-17", "90-20", "50-10", "flowtime"] as TimerMode[]
  ).map((id) => ({ id, label: modeLabel(id) }));

  // Description and full display name for the selected method's card.
  // 90/20 is also known as Ultradian.
  const modeDesc = (m: TimerMode): string => {
    if (m === "regular") return t(lang, "regularTimerDesc");
    if (m === "pomodoro") return t(lang, "pomodoroDesc");
    if (m === "52-17") return t(lang, "mode5217Desc");
    if (m === "90-20") return t(lang, "mode9020Desc");
    if (m === "50-10") return t(lang, "mode5010Desc");
    return t(lang, "flowtimeDesc");
  };
  const modeName = (m: TimerMode): string => {
    if (m === "90-20") return "90/20 (Ultradian)";
    return modeLabel(m);
  };

  // Phase label near the timer — only for technique modes; Regular Timer
  // has no work/break phases.
  const phaseText = mode === "regular" ? null : phase === "work" ? t(lang, "work") : t(lang, "break");
  const phaseLabel =
    mode === "pomodoro" && phaseText
      ? `${phaseText} · ${t(lang, "roundOf")
          .replace("{n}", String(round))
          .replace("{total}", String(POMODORO_ROUNDS))}`
      : phaseText;

  // Focus music — tracks come from the Pixabay API. The player hook swaps
  // the source whenever the track changes; playback is driven by the
  // status below (playing, currentTime and duration are in seconds).
  const hasTracks = tracks.length > 0;
  const currentTrack = hasTracks ? tracks[currentIndex % tracks.length] : null;
  const audioSource = useMemo(
    () => (currentTrack ? { uri: currentTrack.source } : null),
    [currentTrack]
  );
  const player = useAudioPlayer(audioSource);
  const status = useAudioPlayerStatus(player);
  const musicProgress = status.duration > 0 ? status.currentTime / status.duration : 0;

  // Start playback once the user has asked for it and a track is loaded.
  // This also starts the next track after prev/next while playing.
  useEffect(() => {
    if (userPlaying && status.isLoaded && currentTrack) {
      player.play();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userPlaying, status.isLoaded, currentTrack]);

  // When a track finishes, move to the next one. didJustFinish is cleared
  // when the source changes, so this fires once per finished track.
  useEffect(() => {
    if (status.didJustFinish && hasTracks) {
      setCurrentIndex((i) => (i + 1) % tracks.length);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.didJustFinish]);

  const togglePlay = () => {
    if (!hasTracks || !currentTrack) return;
    if (status.playing) {
      setUserPlaying(false);
      player.pause();
    } else {
      setUserPlaying(true);
      player.play();
    }
  };

  const seekToFraction = (fraction: number) => {
    if (!status.duration || status.duration <= 0) return;
    player.seekTo(Math.max(0, Math.min(1, fraction)) * status.duration);
  };

  const prevTrack = () => {
    if (!hasTracks) return;
    setCurrentIndex((i) => (i - 1 + tracks.length) % tracks.length);
  };
  const nextTrack = () => {
    if (!hasTracks) return;
    setCurrentIndex((i) => (i + 1) % tracks.length);
  };

  return (
    <View
      className="flex-1 bg-[#F2E8CF] dark:bg-[#1B2A1D]"
      style={{ paddingTop: Math.max(48, insets.top + 12) }}
    >
      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: 24 }}
        removeClippedSubviews
      >
      <Text className="text-2xl font-bold text-[#1B2A1D] dark:text-[#F2E8CF]">{t(lang, "focus")}</Text>
      <Text className="text-gray-500 dark:text-[#A7C957] mb-4">{t(lang, "focusSubtitle")}</Text>

      {/* Timer — Regular Timer is a normal countdown; the dropdown above
          switches to a technique (Pomodoro, 52/17, 90/20, 50/10, Flowtime). */}
      <View className="rounded-2xl bg-white dark:bg-[#386641] p-5 mb-4">
        {/* Timer mode dropdown — at the top of the timer section. */}
        <View className="mb-5">
          <ModeDropdown
            label={t(lang, "timerMode")}
            valueLabel={modeLabel(mode)}
            open={modeMenuOpen}
            onToggle={() => setModeMenuOpen((o) => !o)}
            options={modeOptions}
            selectedId={mode}
            onSelect={switchMode}
          />
        </View>

        {/* Method description card — shows the selected method's name and
            description, and updates when the dropdown selection changes. */}
        <View className="rounded-2xl bg-[#EAF2E0] dark:bg-[#2A3D2C] border border-[#A7C957] dark:border-[#6A994E] p-4 mb-5">
          <Text className="text-base font-bold text-[#1B2A1D] dark:text-[#F2E8CF] mb-1">
            {modeName(mode)}
          </Text>
          <Text className="text-base text-[#1B2A1D] dark:text-[#F2E8CF]">{modeDesc(mode)}</Text>
        </View>

        {phaseLabel ? (
          <Text className="text-base font-semibold text-center text-[#6A994E] dark:text-[#A7C957] mb-5">
            {phaseLabel}
          </Text>
        ) : null}

        {/* Big centred timer circle with the progress ring. */}
        <View className="items-center mb-5">
          <TimerRing progress={progress}>
            <Text
              className={`text-7xl font-bold text-center ${
                finished ? "text-[#B3261E] dark:text-[#FF8A80]" : "text-[#1B2A1D] dark:text-[#F2E8CF]"
              }`}
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {formatTime(displaySeconds)}
            </Text>
          </TimerRing>
        </View>

        {finished ? (
          <View className="mb-5">
            <Text className="text-lg font-semibold text-center text-[#B3261E] dark:text-[#FF8A80] mb-3">
              {t(lang, "timesUp")}
            </Text>
            <Pressable
              onPress={closeFinished}
              className="rounded-2xl py-3 items-center bg-[#B3261E] dark:bg-[#FF8A80]"
            >
              <Text className="text-white dark:text-[#1B2A1D] text-lg font-bold">{t(lang, "stopSound")}</Text>
            </Pressable>
          </View>
        ) : null}

        {mode === "regular" ? (
          <>
            <Text className="text-base font-semibold text-[#1B2A1D] dark:text-[#F2E8CF] mb-2">
              {t(lang, "timerDuration")}
            </Text>
            <View className="flex-row flex-wrap justify-center gap-2 mb-3">
              {PRESET_MINUTES.map((minutes) => {
                const selected = durationMinutes === minutes && customInput === "";
                return (
                  <Pressable
                    key={minutes}
                    onPress={() => selectDuration(minutes)}
                    className={`rounded-full px-4 py-2 border ${
                      selected
                        ? "bg-[#386641] dark:bg-[#A7C957] border-[#386641] dark:border-[#A7C957]"
                        : "bg-white dark:bg-[#386641] border-[#A7C957] dark:border-[#6A994E]"
                    }`}
                  >
                    <Text
                      className={`font-semibold ${
                        selected ? "text-white dark:text-[#1B2A1D]" : "text-[#1B2A1D] dark:text-[#F2E8CF]"
                      }`}
                    >
                      {minutes} {t(lang, "minutesShort")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="flex-row items-center gap-2 mb-5">
              <TextInput
                value={customInput}
                onChangeText={(text) => setCustomInput(text.replace(/[^0-9]/g, ""))}
                onSubmitEditing={applyCustomMinutes}
                onBlur={applyCustomMinutes}
                keyboardType="number-pad"
                placeholder={t(lang, "customMinutes")}
                placeholderTextColor="#888"
                className="flex-1 rounded-xl border border-[#A7C957] dark:border-[#6A994E] bg-white dark:bg-[#1B2A1D] px-4 py-3 text-base text-[#1B2A1D] dark:text-[#F2E8CF]"
              />
            </View>
          </>
        ) : null}

        <View className="flex-row gap-3">
          <Pressable
            onPress={toggleTimer}
            disabled={startDisabled}
            onPressIn={primaryPress.onPressIn}
            onPressOut={primaryPress.onPressOut}
            className={`flex-1 rounded-2xl py-3 items-center ${
              startDisabled
                ? "bg-[#A7C957] dark:bg-[#6A994E] opacity-50"
                : "bg-[#386641] dark:bg-[#A7C957]"
            }`}
          >
            <Animated.View
              className="flex-row items-center gap-2"
              style={{ transform: [{ scale: primaryPress.scale }] }}
            >
              <PopIcon
                name={running ? "pause" : "play"}
                popKey={running}
                size={20}
                color="#FFFFFF"
                darkColor="#1B2A1D"
              />
              <Text className="text-white dark:text-[#1B2A1D] text-lg font-bold">{primaryLabel}</Text>
            </Animated.View>
          </Pressable>
          <Pressable
            onPress={resetTimer}
            onPressIn={resetPress.onPressIn}
            onPressOut={resetPress.onPressOut}
            className="flex-1 rounded-2xl py-3 items-center border border-[#A7C957] dark:border-[#6A994E]"
          >
            <Animated.View
              className="flex-row items-center gap-2"
              style={{ transform: [{ scale: resetPress.scale }] }}
            >
              <AppIcon name="reset" size={20} color="#1B2A1D" darkColor="#F2E8CF" />
              <Text className="text-[#1B2A1D] dark:text-[#F2E8CF] text-lg font-bold">{t(lang, "reset")}</Text>
            </Animated.View>
          </Pressable>
        </View>

        {isFlowtimeWork ? (
          <Pressable
            onPress={endFlowtimeWork}
            className="rounded-2xl py-3 items-center border border-[#A7C957] dark:border-[#6A994E] mt-3"
          >
            <Text className="text-[#1B2A1D] dark:text-[#F2E8CF] text-lg font-bold">{t(lang, "takeBreak")}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Focus music player — tracks come from the Pixabay API. Without an
          API key it shows how to add one; while loading, or if the load
          fails, it says so instead of showing the controls. */}
      <View className="rounded-2xl bg-white dark:bg-[#386641] p-5">
        {!hasKey ? (
          <Text className="text-base text-gray-500 dark:text-[#A7C957] mb-3">
            {t(lang, "pixabayKeyMissing")}
          </Text>
        ) : musicLoading ? (
          <Text className="text-base text-gray-500 dark:text-[#A7C957] mb-3">
            {t(lang, "musicLoading")}
          </Text>
        ) : musicError ? (
          <Text className="text-base text-gray-500 dark:text-[#A7C957] mb-3">
            {t(lang, "musicError")}
          </Text>
        ) : currentTrack ? (
          <View className="mb-3">
            <Text className="text-base font-semibold text-[#1B2A1D] dark:text-[#F2E8CF]" numberOfLines={1}>
              {currentTrack.title}
            </Text>
            {currentTrack.artist ? (
              <Text className="text-sm text-gray-500 dark:text-[#A7C957]" numberOfLines={1}>
                {currentTrack.artist}
              </Text>
            ) : null}
          </View>
        ) : (
          <Text className="text-base text-gray-500 dark:text-[#A7C957] mb-3">
            {t(lang, "noFocusMusic")}
          </Text>
        )}

        {/* Progress bar — tap to seek. */}
        <Pressable
          onPress={(e) => {
            if (barWidth > 0) seekToFraction(e.nativeEvent.locationX / barWidth);
          }}
          className="mb-4"
        >
          <View
            className="h-2 rounded-full bg-[#E5D9B8] dark:bg-[#2A3D2C] overflow-hidden"
            onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
          >
            <View
              className="h-2 rounded-full bg-[#386641] dark:bg-[#A7C957]"
              style={{ width: `${musicProgress * 100}%` }}
            />
          </View>
        </Pressable>

        <View className="flex-row items-center justify-center gap-6">
          <PressIcon
            name="prev"
            onPress={prevTrack}
            disabled={!hasTracks}
            size={30}
            color="#1B2A1D"
            darkColor="#F2E8CF"
            pressableClassName={hasTracks ? "" : "opacity-40"}
          />
          <Pressable
            onPress={togglePlay}
            disabled={!hasTracks}
            onPressIn={musicPress.onPressIn}
            onPressOut={musicPress.onPressOut}
            className={hasTracks ? "" : "opacity-40"}
          >
            <Animated.View
              className="w-16 h-16 rounded-full bg-[#386641] dark:bg-[#A7C957] items-center justify-center"
              style={{ transform: [{ scale: musicPress.scale }] }}
            >
              <PopIcon
                name={status.playing ? "pause" : "play"}
                popKey={status.playing}
                size={24}
                color="#FFFFFF"
                darkColor="#1B2A1D"
              />
            </Animated.View>
          </Pressable>
          <PressIcon
            name="next"
            onPress={nextTrack}
            disabled={!hasTracks}
            size={30}
            color="#1B2A1D"
            darkColor="#F2E8CF"
            pressableClassName={hasTracks ? "" : "opacity-40"}
          />
        </View>
      </View>
      </ScrollView>
    </View>
  );
}
