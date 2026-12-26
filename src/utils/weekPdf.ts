import { dayShort, listDisplayName, localeFor, t } from "../i18n/strings";
import type { Language, StartDay } from "../storage/settings";
import type { ListDef, Task } from "../types";
import type { WeeklySummary } from "./summary";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The current week's date range, e.g. "21 Dec 2026 – 27 Dec 2026".
export function weekRangeText(startDay: StartDay, lang: Language): string {
  const now = new Date();
  const offset =
    startDay === "sun" ? now.getDay() : startDay === "sat" ? (now.getDay() + 1) % 7 : (now.getDay() + 6) % 7;
  const start = new Date(now);
  start.setDate(now.getDate() - offset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const locale = localeFor(lang);
  const fmt = (d: Date) =>
    d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  return `${fmt(start)} – ${fmt(end)}`;
}

const deadlineText = (deadline: string, lang: Language): string => {
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return deadline;
  return d.toLocaleDateString(localeFor(lang), { day: "numeric", month: "short" });
};

const formatDay = (iso: string, lang: Language): string => {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(localeFor(lang), { weekday: "short", day: "numeric", month: "short" });
};

// "Mon 22 Dec – Sun 28 Dec" for a past week stored as ISO start/end dates.
export function formatWeekRange(weekStart: string, weekEnd: string, lang: Language): string {
  return `${formatDay(weekStart, lang)} – ${formatDay(weekEnd, lang)}`;
}

// A clean, printable week: title, week range, summary, one section per
// visible list, meetings with their day and time, deadlines and notes shown.
// Used for both "Week as PDF" and "Print week".
export function buildWeekHtml(args: {
  tasks: Task[];
  lists: ListDef[];
  summary: WeeklySummary;
  note: string;
  weekRange: string;
  lang: Language;
}): string {
  const { tasks, lists, summary, note, weekRange, lang } = args;
  const visible = lists.filter((l) => l.visible);
  const sections = visible
    .map((l) => {
      const items = tasks.filter((x) => x.list === l.id);
      const lis = items
        .map((x) => {
          const mark = x.done ? "✓" : "○";
          const when = x.day
            ? ` <span class="when">${dayShort(x.day, lang)}${x.time ? ` ${x.time}` : ""}</span>`
            : "";
          const deadline = x.deadline
            ? ` <span class="when">${deadlineText(x.deadline, lang)}</span>`
            : "";
          const noteLine = x.note ? `<div class="note">${escapeHtml(x.note)}</div>` : "";
          return `<li class="${x.done ? "done" : ""}">${mark} ${escapeHtml(x.title)}${when}${deadline}${noteLine}</li>`;
        })
        .join("");
      return `<h2>${escapeHtml(listDisplayName(l, lang))}</h2><ul>${lis || `<li class="empty">${t(lang, "none")}</li>`}</ul>`;
    })
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #1B2A1D; margin: 40px; }
    h1 { color: #386641; margin-bottom: 4px; }
    .range { color: #6A994E; margin-bottom: 8px; }
    h2 { color: #386641; border-bottom: 2px solid #A7C957; padding-bottom: 4px; margin-top: 24px; }
    ul { list-style: none; padding: 0; }
    li { padding: 6px 0; border-bottom: 1px solid #F2E8CF; }
    li.done { color: #6A994E; }
    .when { color: #6A994E; font-size: 0.9em; }
    .note { color: #6A994E; font-size: 0.9em; margin-left: 20px; }
    .empty { color: #A7C957; }
    .note-line { font-style: italic; color: #6A994E; margin-bottom: 8px; }
    .footer { margin-top: 32px; color: #A7C957; font-size: 0.85em; }
  </style></head><body>
    <h1>Weekwise</h1>
    <div class="range">${escapeHtml(weekRange)} — ${summary.done} of ${summary.total} done</div>
    <div class="note-line">${escapeHtml(note)}</div>
    ${sections}
    <div class="footer">Weekwise — ${new Date().toLocaleDateString(localeFor(lang))}</div>
  </body></html>`;
}
