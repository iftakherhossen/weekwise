// The notification inbox — every notification the app has sent, kept on
// the phone so the Notifications tab can list them, newest first.
// Stored in the language that was active when the notification was
// created, like the congratulations summaries.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLanguage, t } from "../i18n/strings";

export type AppNotificationType = "welcome" | "reminder" | "congratulations";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: AppNotificationType;
  createdAt: string; // ISO timestamp, when the app sent it
  read: boolean; // false until the user opens it
}

export const NOTIFICATIONS_KEY = "weekwise.notifications.v1";

export async function loadNotifications(): Promise<AppNotification[]> {
  try {
    const raw = await AsyncStorage.getItem(NOTIFICATIONS_KEY);
    const list = raw ? (JSON.parse(raw) as AppNotification[]) : [];
    // Notifications saved before the read flag existed have no read
    // field — treat them as unread.
    return list.map((item) => ({ ...item, read: item.read ?? false }));
  } catch {
    return [];
  }
}

export async function saveNotifications(list: AppNotification[]): Promise<void> {
  try {
    await AsyncStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(list));
  } catch {
    // Ignore — the inbox just won't persist.
  }
}

// Save a notification to the inbox, newest first. Returns the saved item.
export async function addNotification(entry: {
  title: string;
  message: string;
  type: AppNotificationType;
}): Promise<AppNotification> {
  const list = await loadNotifications();
  const item: AppNotification = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...entry,
    createdAt: new Date().toISOString(),
    read: false,
  };
  await saveNotifications([item, ...list]);
  return item;
}

// Save or refresh an inbox entry with a stable id — one entry per
// reminder. If an entry with this id already exists, its title, message,
// type and time are refreshed but its read flag is kept, so re-scheduling
// never duplicates an entry and never marks a read message unread again.
// If it does not exist, it is added as a new unread entry, newest first.
// The id is stable per reminder (e.g. one per day for the daily priority
// message), so the same reminder posted again refreshes instead of
// duplicating. Returns the saved item.
export async function upsertNotification(entry: {
  id: string;
  title: string;
  message: string;
  type: AppNotificationType;
  createdAt: string; // ISO timestamp — the scheduled time for reminders
}): Promise<AppNotification> {
  const list = await loadNotifications();
  const existing = list.find((item) => item.id === entry.id);
  if (existing) {
    const updated: AppNotification = {
      ...existing,
      title: entry.title,
      message: entry.message,
      type: entry.type,
      createdAt: entry.createdAt,
    };
    await saveNotifications(list.map((item) => (item.id === entry.id ? updated : item)));
    return updated;
  }
  const item: AppNotification = { ...entry, read: false };
  await saveNotifications([item, ...list]);
  return item;
}

// Mark one notification as read (when the user opens it). The dot
// disappears the next time the inbox renders.
export async function markNotificationRead(id: string): Promise<void> {
  const list = await loadNotifications();
  const next = list.map((item) => (item.id === id ? { ...item, read: true } : item));
  await saveNotifications(next);
}

// Seed the welcome notification the first time the user joins — when
// onboarding completes, or on first app open if the inbox is still empty
// (e.g. an existing user opening the app after this inbox was added).
// Only seeds when the inbox is empty, so it never duplicates.
export async function ensureWelcomeNotification(): Promise<void> {
  const list = await loadNotifications();
  if (list.length > 0) return;
  const lang = getLanguage();
  await addNotification({
    title: t(lang, "welcomeNotifTitle"),
    message: t(lang, "welcomeNotifMessage"),
    type: "welcome",
  });
}
