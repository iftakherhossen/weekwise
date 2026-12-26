<<<<<<< HEAD
# weekwise
=======
# Weekwise

**Your week, your rules.** A weekly task app that runs your week the way you run it — 7 days, your own lists, your own rules, and a friendly nudge when you need one.

I built Weekwise because I searched the Play Store for a weekly task app like my own tracker — and found nothing like it. So I'm building the one I wanted.

## Features (v1)

- **Weekly page** — a 7-day system, Monday by default, with a start day you can choose.
- **Custom lists** — swap or add lists beyond reminders and meetings.
- **Rule book** — set your own rules and the app follows them. A week with 0 tasks left earns a small self-gift, for example. Rules can run weekly or over 2, 4 or 5 weeks.
- **Notifications** — you choose how many a day, random or priority-based. Friendly and motivating, never nagging.
- **Weekly summary** — at the end of each week, your week in numbers plus a short personal note: done out of recorded, priorities done and left, busiest day, laziest day, perfect week or not, rewards earned.
- **Weekly bar chart** — tasks done across the week at a glance. Tap a bar to see that day's tasks.
- **Local storage** — your tasks stay on your phone. No account needed for the core.
- **Profile page** — your weekly summary, name, nickname, birthday, theme, language, rules, notification settings, weekly start day and backup.
- **PDF and print** — download the week as a PDF or print it straight from the app.
- **Backup** — connect Google Drive or iCloud to back up, and download a backup file anytime. Before deleting anything, the app tells you to download a backup first.

## Tech stack

- **React Native + TypeScript (Expo)** — one codebase for Android and iOS
- **Local-first storage** — tasks stay on the device; backup only where you choose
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

## Project structure

```
weekwise/
├── assets/               # images, fonts, icons
├── src/
│   ├── components/       # reusable UI: TaskRow, BarChart, lists
│   ├── screens/          # WeeklyScreen, ProfileScreen, RuleBookScreen, ListsScreen
│   ├── navigation/       # stack + tab navigator
│   ├── storage/          # local data: tasks, rules, settings (AsyncStorage)
│   ├── services/         # notifications, PDF/print, backup
│   ├── i18n/             # Bangla (bn), English (en), Finnish (fi)
│   ├── types/            # Task, Week, Rule, Settings
│   ├── hooks/            # useTasks, useWeek, useRules
│   └── utils/            # week math, weekly summary builder
├── App.tsx               # entry point, providers
├── app.json              # Expo config: name, slug, icon, splash
├── package.json
├── tsconfig.json
├── README.md
├── LICENSE
└── .gitignore
```

- `screens/` — one file per screen, matching the v1 features.
- `components/` — shared pieces (TaskRow is used by both to-do and priorities).
- `storage/` — all local data in one place, so the app stays local-first.
- `services/` — things that talk to the phone or outside: notifications, PDF/print, backup.
- `types/` — the data model in one file, so every screen uses the same shape.

## How tasks work

- A to-do or priority task is just a title — no date. You can add an optional deadline and a short note.
- Meetings keep their day and time.
- The bar chart counts tasks by the day they were ticked off. Tapping a bar filters the lists to that day's tasks.
- Adding a task that looks like one you already have shows a gentle suggestion — never a block.

## Roadmap

- [x] Sprint 1 — Design: weekly page prototype, data model
- [ ] Sprint 2 — Project setup: Expo project, GitHub repo, first push
- [ ] Sprint 3+ — Weekly page, lists, rule book, notifications, summary, chart, storage, profile, PDF/print, backup

## License

MIT — see [LICENSE](LICENSE).

## Author

Built by [Iftakher Hossen](https://github.com/iftakherhossen) — [iftakherhossen.dev](https://iftakherhossen.vercel.app)
>>>>>>> ccff0c7 (initial-project-setup)
