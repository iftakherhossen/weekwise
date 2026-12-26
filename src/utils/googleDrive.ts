// Google Drive sync. The app signs in with the user's Google account and
// keeps one file, weekwise-backup.json, on their Drive — created by the app,
// so it is the only file the app can see (drive.file scope). The OAuth
// client IDs come from the .env file (EXPO_PUBLIC_GOOGLE_*_CLIENT_ID);
// without them Drive stays off and the app says so instead of failing quietly.

export interface GoogleClientIds {
  web?: string;
  ios?: string;
  android?: string;
}

export function getGoogleClientIds(): GoogleClientIds | null {
  const ids: GoogleClientIds = {
    web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  };
  if (!ids.web && !ids.ios && !ids.android) return null;
  return ids;
}

const BACKUP_FILE_NAME = "weekwise-backup.json";

async function driveFetch(token: string, url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`drive ${res.status}`);
  return res;
}

export async function findBackupFileId(token: string): Promise<string | null> {
  const q = encodeURIComponent(`name = '${BACKUP_FILE_NAME}' and trashed = false`);
  const res = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`
  );
  const json = (await res.json()) as { files?: { id: string }[] };
  return json.files?.[0]?.id ?? null;
}

// Create the backup file on Drive, or update it when it is already there.
export async function uploadBackupToDrive(token: string, json: string): Promise<void> {
  const id = await findBackupFileId(token);
  if (id) {
    await driveFetch(token, `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: json,
    });
    return;
  }
  const metadata = { name: BACKUP_FILE_NAME, mimeType: "application/json" };
  const boundary = "weekwise-backup";
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n` +
    `${json}\r\n--${boundary}--`;
  await driveFetch(token, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
}

// Download the backup file's contents, or null when there is none yet.
export async function downloadBackupFromDrive(token: string): Promise<string | null> {
  const id = await findBackupFileId(token);
  if (!id) return null;
  const res = await driveFetch(token, `https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
  return res.text();
}
