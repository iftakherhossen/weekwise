# Weekwise

**Your week, your rules.** A weekly task app that runs your week the way you run it — 7 days, your own lists, your own rules, and a friendly nudge when you need one.

I built Weekwise because I searched the Play Store for a weekly task app like my own tracker — and found nothing like it. So I'm building the one I wanted.

## Features (v1)

- **Weekly page** — a 7-day system, Monday by default, with a start day you can choose (Monday, Sunday or Saturday). Navigate between weeks, and past weeks stay viewable — incomplete tasks carry over to the next week.
- **Custom lists** — swap, add, rename, reorder or hide lists beyond reminders and meetings.
- **Rule book** — set your own rules and the app follows them. A week with 0 tasks left earns a small self-gift, for example. Rules can run weekly, over 2, 4 or 5 weeks, or on custom weeks or dates. A rule card can hold several items, and each rule is Active or Inactive. (Lives inside Profile.)
- **Notifications** — you choose how many a day, random or priority-based. Friendly and motivating, never nagging. Meeting reminders come 5 or 10 minutes before, or at a custom time you set (minutes, hours or days). A "Remind at" time on a Reminders-list task schedules a notification at that time. Every scheduled reminder also appears in the notifications inbox (newest first, with an icon by type and a one-line description; tap one to read the full message and when it was sent, and it is marked read — unread ones show a dot). A high-priority task that is still undone gets one inbox-only message a day (no push notification) until it is done, based on its priority level (1–5). The inbox is the complete record of everything the app sent, push or not.
- **Weekly summary** — your week in numbers plus a short personal note: done out of recorded, priorities done and left, busiest day(s) and laziest day(s) with how many of each that week, perfect week or not, rewards earned. A perfect week (0 tasks left) shows a congratulations message with the first rule's reward.
- **Weekly bar chart** — tasks done across the week at a glance. Tap a bar to see that day's tasks.
- **Local storage** — your tasks stay on your phone. No account needed for the core.
- **Profile page** — a menu with four pages: Settings, Weekly Summary, Rule Book and Lists. Settings is one page with five cards: Personal information (name, nickname, birthday), App settings (appearance — Light, Dark or Automatic by default — language, country, week start day, weekend days), Notifications (task and meeting reminders, notification sound, timer sound), Backup (Google Drive, restore from file, import data from device, download backup, print your list) and Danger Zone (Reset the App). Every long page starts from the top when you go back to it.
- **First run** — the app asks just two things: your country and your nickname. Your country sets the week start day and weekend automatically, so you don't have to set them by hand. The country picker suggests your country at the top (detected from the device), but never pre-fills it.
- **PDF and print** — "Print your list": pick a week and print it as a portrait A4 sheet in the paper template (week number + dates, your own lists, checkboxes on ruled lines).
- **Backup** — back up to Google Drive, or save a backup file to share anywhere (including iCloud Drive). "Restore from file" replaces everything with the file; "Import data from device" imports only the to-dos from the file — no rules, lists, profile, theme or settings — from any week in it, past, present or future: a week's to-dos are merged into the current week when they belong to it, or into the archive otherwise (a week already there gets its missing to-dos added, never overwritten), and to-dos already in the app are skipped. Before deleting anything, the app tells you to download a backup first. Note: Google Drive sign-in does not work in Expo Go (Google rejects the Expo Go redirect); it needs a development build.
- **Danger Zone** — one button, "Reset the App" (red-bordered). Tapping it opens a sheet where you must type "confirm delete" — the Reset button stays disabled until the text matches, and Cancel closes it without doing anything. Reset is a full factory reset: it cancels all scheduled reminders and removes every stored key (tasks, lists, rules, week history, current-week marker, profile, archive, notifications inbox, congratulations, theme, language, last-backup time), then saves back the 4 default lists (Priorities, To-do, Meetings, Reminders) and the single default rule (complete the week with 0 tasks left, "You deserve a gift"), so the app is exactly as a fresh install — with no profile stored, onboarding shows again on next launch, appearance is back to Automatic, and it shows an "App reset." toast.
- **Focus page** — a timer with modes: Regular Timer (30 minutes by default), Pomodoro (25/5, with a 15-minute long break after 4 rounds), 52/17, 90/20, 50/10 and Flowtime. Each phase waits for Start and never auto-starts. When a timer finishes it plays the tone you picked (see Sounds). There is no music player: Pixabay has no audio API, so the music part was removed on 27 Dec 2026.
- **Sounds** — 10 bundled alarm tones (Mixkit, royalty-free) plus the default beep. The timer sound is one line with an on/off toggle in the Notifications card, below the notification sound picker; when on, pick one tone (it plays a preview). The notification sound picker (same tones) is in the same card — but a custom notification sound only works in a development build, not in Expo Go, where the phone's default sound still plays.
- **Logo** — a person pushing a calendar: people trying to be productive. Deep green (#386641), cream (#F2E8CF), light green (#A7C957).

## Tech stack

- **Expo SDK 58, React Native + TypeScript (Expo Router)** — one codebase for Android and iOS
- **NativeWind (Tailwind CSS)** — styling
- **Nunito** — the app font, with true Bold and SemiBold
- **AsyncStorage** — local-first storage; tasks stay on the device, backup only where you choose
- **expo-notifications** — task and meeting reminders
- **expo-audio** — the timer tones
- **Languages at launch:** Bangla, English, Finnish

## Getting started

Prerequisites: Node.js (LTS), npm, and the Expo Go app on your phone.

```bash
git clone https://github.com/iftakherhossen/weekwise.git
cd weekwise
npm install
npx expo start
```

Scan the QR code with Expo Go (Android) or your camera (iOS) to run it on your phone.

### API keys (`.env`)

Create a `.env` file in the project root with:

```env
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=
```

- The `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` values — Google OAuth client IDs from the [Google Cloud Console](https://console.cloud.google.com). They power the Google Drive backup. The Android one needs the app's SHA-1 fingerprint, which comes from the EAS keystore when the Android app is built.
- The Pixabay API key (`EXPO_PUBLIC_PIXABAY_API_KEY`) is no longer used — the focus music player was removed on 27 Dec 2026 (Pixabay has no audio API).

`.env` is gitignored — keys never go into the repo. Restart the Expo dev server after creating or changing `.env`, so Metro picks up the new values.

## Distribution

Weekwise is **not** published to the Play Store or App Store. It is shared directly: an Android APK (built with EAS Build or locally) that people install straight from the file, or download from [my portfolio](https://iftakherhossen.vercel.app). iPhone users get it via TestFlight if needed.

## Project structure

```
weekwise/
├── assets/               # images, fonts, icons, sounds
├── src/
│   ├── app/              # Expo Router screens: (tabs) — index (Week), focus, notifications, profile (hub: settings, summary, rules, lists); task/[id] above the tabs
│   ├── components/       # reusable UI: TaskRow, BarChart, BottomSheetModal, Toast, AnimatedGlyph, Onboarding, CountryPicker
│   ├── storage/          # local data: tasks, lists, rules, settings, week history, week archive, notifications, congratulations (AsyncStorage)
│   ├── utils/            # week math, notifications, summary builder, week PDF, backup, Google Drive, timer tones
│   ├── data/             # country list
│   ├── i18n/             # Bangla (bn), English (en), Finnish (fi)
│   └── types/            # Task, Week, Rule, Settings
├── app.json              # Expo config: name, slug, icon, splash
├── package.json
├── tsconfig.json
├── README.md
├── LICENSE
└── .gitignore
```

- `app/` — one file per screen, matching the v1 features (Expo Router file-based routing).
- `components/` — shared pieces (TaskRow is used by both to-do and priorities).
- `storage/` — all local data in one place, so the app stays local-first.
- `utils/` — things that talk to the phone or outside: notifications, PDF/print, backup, timer tones.
- `types/` — the data model in one file, so every screen uses the same shape.

## How tasks work

- A to-do or priority task is just a title — no date. You can add an optional deadline and a short note.
- Meetings keep their day and time.
- The bar chart counts tasks by the day they were ticked off. Tapping a bar filters the lists to that day's tasks.
- Adding a task that looks like one you already have shows a gentle suggestion — never a block.

## Status

Work happens on the `v1` branch. It is merged to `main` only after all features are checked — and only after testing. Last push: commit `efd260ee` (26 Dec 2026). The 27 Dec 2026 work (nav restructure, music removal, timer tones, notification inbox fixes, import data from device, logo, Reset the App / Danger Zone, import refinement) is not pushed yet.

## License

MIT — see [LICENSE](LICENSE).

## Author

Built by [Iftakher Hossen](https://github.com/iftakherhossen) — [iftakherhossen.dev](https://iftakherhossen.vercel.app)
