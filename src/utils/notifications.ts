import * as Notifications from "expo-notifications";
import { t } from "../i18n/strings";
import { datedLabel, orderTasksForReminders } from "./reminderOrder";
import type { Language, ProfileSettings, StartDay } from "../storage/settings";
import type { Task } from "../types";

// Times of day for the task reminders (24h). The first `count` of these are used.
const REMINDER_TIMES = [9, 13, 17, 20, 21];

// Show reminders as banners with sound while the app is open.
export function setupNotificationHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === "granted") return true;
    const { status: next } = await Notifications.requestPermissionsAsync();
    return next === "granted";
  } catch {
    return false;
  }
}

// Timer finished — an immediate local notification with the phone's
// notification sound. expo-av can't be used for the timer sound: its
// native module isn't in the Expo Go app, so the notification sound plus
// vibration is the Expo Go–compatible alert. Returns the notification id
// so the caller can dismiss it when the user closes the alert, or null
// when notifications aren't permitted or the schedule fails — the
// on-screen "Time's up!" state and the vibration still fire either way.
export async function notifyTimerFinished(lang: Language): Promise<string | null> {
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return null;
    return await Notifications.scheduleNotificationAsync({
      content: { title: t(lang, "notifTitle"), body: t(lang, "timesUp"), sound: true },
      trigger: null,
    });
  } catch {
    return null;
  }
}

// Dismiss a timer notification (e.g. when the user taps Stop on the
// "Time's up!" alert). Ignores failures — it may already be gone.
export async function dismissTimerNotification(id: string): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(id);
  } catch {
    // Already dismissed — ignore.
  }
}

const todayDay = () => {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return days[new Date().getDay()];
};

// Dated tasks jump the queue — today's meetings first, then any task with
// a day/time or a deadline (earliest first), then everything else.
// Same rule for random and priority; deadlines count as dated.
function pickTask(tasks: Task[], type: "random" | "priority"): Task | null {
  const ordered = orderTasksForReminders(tasks, todayDay());
  if (ordered.length === 0) return null;
  if (type === "priority") {
    const priorities = ordered.filter((t) => t.list === "priority");
    return priorities[0] ?? ordered[0];
  }
  const dated = ordered.filter((t) => t.day || t.time || t.deadline);
  const pool = dated.length > 0 ? dated : ordered;
  return pool[Math.floor(Math.random() * pool.length)];
}

// A dated task is named with its day/time or deadline, so it is visible
// in the reminder. `datedLabel` returns null for undated tasks.
function taskLabel(task: Task, lang: Language): string {
  const dated = datedLabel(task, lang);
  return dated ? `${task.title} (${dated})` : task.title;
}

// The date and time of a meeting this week, from its weekday and time.
// Returns null when the day or time can't be read.
function meetingDate(day: string, time: string, startDay: StartDay): Date | null {
  const orderMon = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const orderSun = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const orderSat = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
  const order = startDay === "sun" ? orderSun : startDay === "sat" ? orderSat : orderMon;
  const idx = order.indexOf(day);
  if (idx < 0) return null;
  const [h, m] = time.split(":").map((x) => parseInt(x, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const start = new Date();
  const offset =
    startDay === "sun" ? start.getDay() : startDay === "sat" ? (start.getDay() + 1) % 7 : (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - offset);
  start.setDate(start.getDate() + idx);
  start.setHours(h, m, 0, 0);
  return start;
}

async function scheduleTaskReminders(tasks: Task[], profile: ProfileSettings, lang: Language): Promise<void> {
  if (profile.notifCount <= 0) return;
  const undoneCount = tasks.filter((t) => !t.done).length;
  if (undoneCount === 0) return;
  const now = new Date();
  const times = REMINDER_TIMES.slice(0, profile.notifCount);
  for (const hour of times) {
    const at = new Date(now);
    at.setHours(hour, 0, 0, 0);
    if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
    const task = pickTask(tasks, profile.notifType);
    if (!task) break;
    const body = t(lang, "notifBody")
      .replace("{n}", String(undoneCount))
      .replace("{task}", taskLabel(task, lang));
    await Notifications.scheduleNotificationAsync({
      content: { title: t(lang, "notifTitle"), body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}

// Lead time in minutes, expressed in the biggest whole unit: 120
// minutes becomes 2 hours, 1440 becomes 1 day, 90 stays 90 minutes.
// Used both for the friendly notification message and for the Custom
// input on Profile, so a stored value reloads in the unit it was set in.
export type LeadUnit = "minutes" | "hours" | "days";

export function bestLeadUnit(minutes: number): { value: number; unit: LeadUnit } {
  if (minutes > 0 && minutes % 1440 === 0) return { value: minutes / 1440, unit: "days" };
  if (minutes > 0 && minutes % 60 === 0) return { value: minutes / 60, unit: "hours" };
  return { value: minutes, unit: "minutes" };
}

export function leadTimeText(minutes: number, lang: Language): string {
  const { value, unit } = bestLeadUnit(minutes);
  const key =
    unit === "days"
      ? value === 1
        ? "dayOne"
        : "dayMany"
      : unit === "hours"
        ? value === 1
          ? "hourOne"
          : "hourMany"
        : value === 1
          ? "minuteOne"
          : "minuteMany";
  return `${value} ${t(lang, key)}`;
}

async function scheduleMeetingReminders(tasks: Task[], profile: ProfileSettings, lang: Language): Promise<void> {
  if (!profile.meetingReminders) return;
  const now = new Date();
  const meetings = tasks.filter((t) => !t.done && t.day && t.time);
  for (const meeting of meetings) {
    const at = meetingDate(meeting.day as string, meeting.time as string, profile.startDay);
    if (!at) continue;
    at.setMinutes(at.getMinutes() - profile.meetingMinutesBefore);
    if (at.getTime() <= now.getTime()) continue;
    const body = t(lang, "notifMeetingBody")
      .replace("{task}", taskLabel(meeting, lang))
      .replace("{duration}", leadTimeText(profile.meetingMinutesBefore, lang));
    await Notifications.scheduleNotificationAsync({
      content: { title: t(lang, "notifMeetingTitle"), body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}

// Cancel today's reminders and schedule fresh ones from the current tasks
// and the notification settings on Profile: task reminders and meeting
// reminders are separate kinds, each with its own settings. Call it
// whenever the tasks or the settings change, so the reminders always match
// the week as it stands.
export async function rescheduleReminders(
  tasks: Task[],
  profile: ProfileSettings,
  lang: Language
): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const granted = await ensureNotificationPermission();
    if (!granted) return;
    await scheduleTaskReminders(tasks, profile, lang);
    await scheduleMeetingReminders(tasks, profile, lang);
  } catch {
    // Ignore — the reminders just won't be scheduled.
  }
}
