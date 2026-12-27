// Bundled timer alarm tones (assets/sounds/). The Focus timer plays the
// selected tone when a timer finishes. "default" is the original beep
// (timer-done.wav) and stays the default; "tone-01" .. "tone-10" are the
// ten royalty-free alarm tones bundled with the app (Mixkit sound effects,
// free to use in personal and commercial projects, no attribution
// required). Names are string keys so the picker shows them in the user's
// language.
import type { StringKey } from "../i18n/strings";

export const TIMER_TONES: { id: string; nameKey: StringKey; source: any }[] = [
  { id: "default", nameKey: "toneDefault", source: require("../../assets/sounds/timer-done.wav") },
  { id: "tone-01", nameKey: "toneClassic", source: require("../../assets/sounds/tone-01.mp3") },
  { id: "tone-02", nameKey: "toneFacility", source: require("../../assets/sounds/tone-02.mp3") },
  { id: "tone-03", nameKey: "toneAlert", source: require("../../assets/sounds/tone-03.mp3") },
  { id: "tone-04", nameKey: "toneBuzzer", source: require("../../assets/sounds/tone-04.mp3") },
  { id: "tone-05", nameKey: "toneUrgent", source: require("../../assets/sounds/tone-05.mp3") },
  { id: "tone-06", nameKey: "toneOrchestral", source: require("../../assets/sounds/tone-06.mp3") },
  { id: "tone-07", nameKey: "toneIndustry", source: require("../../assets/sounds/tone-07.mp3") },
  { id: "tone-08", nameKey: "toneDigital", source: require("../../assets/sounds/tone-08.mp3") },
  { id: "tone-09", nameKey: "toneRetro", source: require("../../assets/sounds/tone-09.mp3") },
  { id: "tone-10", nameKey: "toneRooster", source: require("../../assets/sounds/tone-10.mp3") },
];

// The audio source for a saved tone id. An unknown id (e.g. from an older
// build) falls back to the default beep instead of failing silently.
export function timerToneSource(id: string): any {
  return (TIMER_TONES.find((tone) => tone.id === id) ?? TIMER_TONES[0]).source;
}

// The bundled .wav filename for a tone, for use as a notification sound
// (expo-notifications plugin "sounds" in app.json — iOS needs a .wav in
// the app bundle, and the file must be under 30 seconds). The original
// beep is already a .wav; the ten tones each have a matching .wav
// converted from their .mp3. Only the base filename is needed — the
// plugin puts the file in the bundle at build time.
export function notificationSoundFile(id: string): string {
  const tone = TIMER_TONES.find((t) => t.id === id) ?? TIMER_TONES[0];
  return tone.id === "default" ? "timer-done.wav" : `${tone.id}.wav`;
}
