import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { t } from "../i18n/strings";
import { loadProfile } from "../storage/settings";
import { upsertNotification } from "../storage/notifications";
import { notificationSoundFile } from "./timerTones";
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

// The sound for a notification: the tone picked in Settings (its bundled
// .wav filename), but ONLY in a development build or standalone app.
// Custom notification sounds are bundled at build time through the
// expo-notifications plugin in app.json, so in Expo Go the file isn't in
// the app — there the phone's default sound plays instead (returning
// `true`), which keeps the reminders audible instead of risking a silent
// notification from a missing file. When no profile is passed (the timer
// alert), the saved profile is read fresh so the current pick is used.
async function notificationSound(profile?: ProfileSettings): Promise<string | boolean> {
  const inDevBuild =
    Constants.executionEnvironment === "standalone" || Constants.executionEnvironment === "bare";
  if (!inDevBuild) return true;
  const soundId = profile?.notificationSound ?? (await loadProfile())?.notificationSound ?? "tone-06";
  return notificationSoundFile(soundId);
}

// Timer finished — an immediate local notification with the notification
// sound picked in Settings (in a dev build; the phone's default sound in
// Expo Go). expo-av can't be used for the timer sound: its native module
// isn't in the Expo Go app, so the notification sound plus vibration is
// the Expo Go–compatible alert. Returns the notification id so the caller
// can dismiss it when the user closes the alert, or null when
// notifications aren't permitted or the schedule fails — the on-screen
// "Time's up!" state and the vibration still fire either way.
export async function notifyTimerFinished(lang: Language): Promise<string | null> {
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return null;
    return await Notifications.scheduleNotificationAsync({
      content: { title: t(lang, "notifTitle"), body: t(lang, "timesUp"), sound: await notificationSound() },
      trigger: null,
    });
  } catch {
    return null;
  }
}

// Record a scheduled reminder in the inbox (Part A / Gap 1): one entry
// per reminder, keyed by a stable id, so re-scheduling refreshes the
// entry instead of duplicating it. The entry's time is the scheduled
// time, so the inbox shows when the reminder is due, with the clock icon
// and unread (dot) until opened. A failure here is silent — the push
// still works; the inbox entry just won't be there.
async function recordReminderInbox(id: string, title: string, body: string, at: Date): Promise<void> {
  try {
    await upsertNotification({ id, title, message: body, type: "reminder", createdAt: at.toISOString() });
  } catch {
    // Ignore — the push still works.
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

// Local date as YYYY-MM-DD (not UTC) — the day the user sees. Used for
// the stable inbox ids, so a reminder is once per local day.
function localDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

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
      content: { title: t(lang, "notifTitle"), body, sound: await notificationSound(profile) },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    // The same reminder also appears in the inbox (Part A). One entry per
    // task per day — if two time slots pick the same task, the second
    // refreshes the first entry instead of adding a look-alike duplicate.
    // (The push banner still fires at each scheduled time.)
    const day = localDate(at);
    await recordReminderInbox(`reminder-nudge-${day}-${task.id}`, t(lang, "notifTitle"), body, at);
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
      content: { title: t(lang, "notifMeetingTitle"), body, sound: await notificationSound(profile) },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    // The same reminder also appears in the inbox (Part A). One entry per
    // meeting task, so re-scheduling refreshes it instead of duplicating
    // it when the time or lead changes.
    await recordReminderInbox(`reminder-meeting-${meeting.id}`, t(lang, "notifMeetingTitle"), body, at);
  }
}

// Third kind (Gap 2): a Reminders-list task with a "Remind at" time gets
// a notification at that time. The day comes from the task (its weekday),
// falling back to today when the task has no day; only future times are
// scheduled, like meeting reminders. A Reminders-list task with no
// remindTime gets no specific-time reminder. The banner names the task,
// and the same reminder also appears in the inbox (Part A).
async function scheduleRemindAtReminders(tasks: Task[], profile: ProfileSettings, lang: Language): Promise<void> {
  const now = new Date();
  for (const task of tasks) {
    if (task.list !== "reminder" || task.done || !task.remindTime) continue;
    const at = meetingDate(task.day ?? todayDay(), task.remindTime, profile.startDay);
    if (!at || at.getTime() <= now.getTime()) continue;
    const title = t(lang, "notifRemindTitle");
    const body = t(lang, "notifRemindBody")
      .replace("{task}", task.title)
      .replace("{time}", task.remindTime);
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: await notificationSound(profile) },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    await recordReminderInbox(`reminder-remindat-${task.id}`, title, body, at);
  }
}

// In-app-only daily reminder (Part B): if a priority task is still
// undone, post ONE inbox message a day naming the top one — the highest
// priority level (1-5; 5 is the top). No push notification and no banner,
// inbox only. The entry is keyed by the date, so it is posted once a day
// and refreshed (not duplicated) if the top task changes; once the top
// task is done, the next day's check names the next one, and when none
// are left, nothing is posted. It does not count against the
// "Reminders per day" push limit.
export async function postDailyPriorityReminder(tasks: Task[], lang: Language): Promise<void> {
  try {
    const undone = tasks.filter(
      (task) => !task.done && task.list === "priority" && typeof task.priority === "number"
    );
    if (undone.length === 0) return;
    // Highest level first; among ties, the earliest created.
    const top = [...undone].sort(
      (a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.createdAt.localeCompare(b.createdAt)
    )[0];
    const today = localDate(new Date());
    const title = t(lang, "priorityDailyTitle");
    const body = t(lang, "priorityDailyBody")
      .replace("{task}", top.title)
      .replace("{level}", String(top.priority ?? ""));
    await upsertNotification({
      id: `priority-daily-${today}`,
      title,
      message: body,
      type: "reminder",
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Ignore — the inbox entry just won't be there.
  }
}

// Cancel every scheduled local notification — e.g. when the app is
// reset, so no old reminder fires after the reset.
export async function cancelAllReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore — there may be nothing scheduled.
  }
}

// Cancel today's reminders and schedule fresh ones from the current tasks
// and the notification settings on Profile. Three kinds are scheduled:
// the fixed-time task nudges (governed by "Reminders per day"), the
// meeting reminders (governed by the Meeting reminders toggle and
// Minutes-before), and the per-task "Remind at" reminders for the
// Reminders list. Call it whenever the tasks or the settings change, so
// the reminders always match the week as it stands. Re-scheduling never
// duplicates inbox entries — each reminder refreshes its own entry.
export async function rescheduleReminders(
  tasks: Task[],
  profile: ProfileSettings,
  lang: Language
): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const granted = await ensureNotificationPermission();
    if (granted) {
      await scheduleTaskReminders(tasks, profile, lang);
      await scheduleMeetingReminders(tasks, profile, lang);
      await scheduleRemindAtReminders(tasks, profile, lang);
    }
  } catch {
    // Ignore — the reminders just won't be scheduled.
  }
  // In-app-only daily priority reminder (Part B): inbox only, no push, so
  // it runs even when push permission is missing or scheduling failed.
  await postDailyPriorityReminder(tasks, lang);
}
