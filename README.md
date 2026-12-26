# Weekwise

**Your week, your rules.** A weekly task app that runs your week the way you run it — 7 days, your own lists, your own rules, and a friendly nudge when you need one.

I built Weekwise because I searched the Play Store for a weekly task app like my own tracker — and found nothing like it. So I'm building the one I wanted.

## Features (v1)

- **Weekly page** — a 7-day system, Monday by default, with a start day you can choose (Monday, Sunday or Saturday). Navigate between weeks, and past weeks stay viewable — incomplete tasks carry over to the next week.
- **Custom lists** — swap, add, rename, reorder or hide lists beyond reminders and meetings.
- **Rule book** — set your own rules and the app follows them. A week with 0 tasks left earns a small self-gift, for example. Rules can run weekly, over 2, 4 or 5 weeks, or on custom weeks or dates. A rule card can hold several items, and each rule is Active or Inactive.
- **Notifications** — you choose how many a day, random or priority-based. Friendly and motivating, never nagging. Meeting reminders come 5 or 10 minutes before, or at a custom time you set (minutes, hours or days).
- **Weekly summary** — your week in numbers plus a short personal note: done out of recorded, priorities done and left, busiest day, laziest day, perfect week or not, rewards earned.
- **Weekly bar chart** — tasks done across the week at a glance. Tap a bar to see that day's tasks.
- **Local storage** — your tasks stay on your phone. No account needed for the core.
- **Profile page** — your weekly summary, name, nickname, birthday, theme, language, week start day, weekend days, notification settings and backup.
- **PDF and print** — download the week as a PDF or print it straight from the app.
- **Backup** — back up to Google Drive, or save a backup file to share anywhere (including iCloud Drive). Before deleting anything, the app tells you to download a backup first.
- **Focus page** — a timer with modes: Regular Timer, Pomodoro (25/5), 52/17, 90/20, 50/10 and Flowtime, plus a focus music player that streams ambient tracks from Pixabay.

## Tech stack

- **Expo SDK 58, React Native + TypeScript (Expo Router)** — one codebase for Android and iOS
- **NativeWind (Tailwind CSS)** — styling
- **AsyncStorage** — local-first storage; tasks stay on the device, backup only where you choose
- **expo-notifications** — task and meeting reminders
- **expo-audio** — focus music playback and the timer sound
- **Pixabay API** — focus music tracks (ambient, lo-fi, meditation, rain)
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
EXPO_PUBLIC_PIXABAY_API_KEY=
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=
```

- `EXPO_PUBLIC_PIXABAY_API_KEY` — a free Pixabay API key, from [pixabay.com/api/docs](https://pixabay.com/api/docs). It powers the focus music player.
- The `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` values — Google OAuth client IDs from the [Google Cloud Console](https://console.cloud.google.com). They power the Google Drive backup. The Android one needs the app's SHA-1 fingerprint, which comes from the EAS keystore when the Android app is built.

`.env` is gitignored — keys never go into the repo. Restart the Expo dev server after creating or changing `.env`, so Metro picks up the new values.

## Distribution

Weekwise is **not** published to the Play Store or App Store. It is shared directly: an Android APK (built with EAS Build or locally) that people install straight from the file, or download from [my portfolio](https://iftakherhossen.vercel.app). iPhone users get it via TestFlight if needed.

## Project structure

```
weekwise/
├── assets/               # images, fonts, icons, sounds
├── src/
│   ├── app/              # Expo Router screens: index (Week), lists, focus, rules, profile, task/[id]
│   ├── components/       # reusable UI: TaskRow, BarChart, BottomSheetModal, Toast, AnimatedGlyph
│   ├── storage/          # local data: tasks, lists, rules, settings, week history (AsyncStorage)
│   ├── utils/            # week math, notifications, summary builder, week PDF, backup, Google Drive, focus music
│   ├── data/             # focus track list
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
- `utils/` — things that talk to the phone or outside: notifications, PDF/print, backup, focus music.
- `types/` — the data model in one file, so every screen uses the same shape.

## How tasks work

- A to-do or priority task is just a title — no date. You can add an optional deadline and a short note.
- Meetings keep their day and time.
- The bar chart counts tasks by the day they were ticked off. Tapping a bar filters the lists to that day's tasks.
- Adding a task that looks like one you already have shows a gentle suggestion — never a block.

## Status

Work happens on the `v1` branch. It is merged to `main` only after all features are checked.

## License

MIT — see [LICENSE](LICENSE).

## Author

Built by [Iftakher Hossen](https://github.com/iftakherhossen) — [iftakherhossen.dev](https://iftakherhossen.vercel.app)
