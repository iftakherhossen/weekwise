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

// One task row: a checkbox (✓ when done, empty when not) and the title on
// a ruled (dotted) line, with the day/time, deadline and note underneath.
const taskRow = (x: Task, lang: Language): string => {
  const box = x.done ? "☑" : "□";
  const when = x.day
    ? ` <span class="when">${dayShort(x.day, lang)}${x.time ? ` ${x.time}` : ""}</span>`
    : "";
  const deadline = x.deadline
    ? ` <span class="when">${deadlineText(x.deadline, lang)}</span>`
    : "";
  const noteLine = x.note ? `<div class="note">${escapeHtml(x.note)}</div>` : "";
  return `<div class="row ${x.done ? "done" : ""}"><span class="box">${box}</span><span class="title">${escapeHtml(x.title)}${when}${deadline}</span></div>${noteLine}`;
};

// Blank ruled lines to write on (for a list with no tasks yet).
const blankRows = (count: number): string =>
  Array.from({ length: count }, () => `<div class="row"><span class="box">□</span><span class="title">&nbsp;</span></div>`).join("");

// A section in the paper-template style: a vertical pill label on the
// side (the list's name) and the list's tasks with checkboxes + lines.
const listSection = (list: ListDef, items: Task[], lang: Language, main: boolean): string => {
  const rows = items.map((x) => taskRow(x, lang)).join("") || blankRows(3);
  return `<section class="${main ? "main" : "cell"}"><div class="pill">${escapeHtml(listDisplayName(list, lang).toUpperCase())}</div><div class="body">${rows}</div></section>`;
};

// A clean, printable week in the paper-template style (portrait):
// "TO DO LIST" title, the WEEK line (week number + dates), then the
// user's own lists — the To-do list as the main section, the other lists
// in a grid, and the Reminders list as a rounded box to write in.
// Used for "Print your list" (expo-print).
export function buildWeekHtml(args: {
  tasks: Task[];
  lists: ListDef[];
  summary: WeeklySummary;
  note: string;
  weekRange: string;
  weekNumber: number;
  lang: Language;
}): string {
  const { tasks, lists, summary, note, weekRange, weekNumber, lang } = args;
  const visible = lists.filter((l) => l.visible);
  const itemsOf = (list: ListDef) => tasks.filter((x) => x.list === list.id);
  // The To-do list is the main section; the Reminders list is the rounded
  // box at the end; every other list (Priorities, Meetings, custom lists)
  // goes in the grid between them, in the user's list order.
  const mainList = visible.find((l) => l.id === "todo") ?? visible[0];
  const reminderList = visible.find((l) => l.id === "reminder");
  const gridLists = visible.filter((l) => l !== mainList && l !== reminderList);
  const weekLine = `${t(lang, "weekNumber").replace("{n}", String(weekNumber))} — ${weekRange}`;
  const mainSection = mainList ? listSection(mainList, itemsOf(mainList), lang, true) : "";
  const gridSections = gridLists.map((l) => listSection(l, itemsOf(l), lang, false)).join("");
  const reminderItems = reminderList ? itemsOf(reminderList) : [];
  const reminderRows =
    reminderItems.map((x) => taskRow(x, lang)).join("") || blankRows(4);
  const reminderBox = reminderList
    ? `<section class="reminder-box"><div class="reminder-title">${escapeHtml(listDisplayName(reminderList, lang).toUpperCase())}</div><div class="body">${reminderRows}</div></section>`
    : "";
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @page { size: A4 portrait; margin: 16mm 14mm; }
    body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #1B2A1D; background: #F2E8CF; margin: 0; }
    h1 { color: #386641; font-size: 34px; letter-spacing: 2px; margin: 0 0 4px 0; }
    .week-line { color: #386641; font-size: 16px; font-weight: bold; margin-bottom: 2px; }
    .done-line { color: #6A994E; font-size: 13px; margin-bottom: 4px; }
    .note-line { font-style: italic; color: #6A994E; font-size: 13px; margin-bottom: 14px; }
    section { display: flex; background: #FAF7EC; border: 2px solid #386641; border-radius: 16px; margin-bottom: 14px; overflow: hidden; }
    section.main { min-height: 260px; }
    section.cell { min-height: 150px; }
    .grid { display: flex; gap: 14px; }
    .grid section { flex: 1; }
    .pill { background: #386641; color: #F2E8CF; font-weight: bold; font-size: 15px; letter-spacing: 2px; writing-mode: vertical-rl; text-orientation: mixed; display: flex; align-items: center; justify-content: center; padding: 12px 6px; flex-shrink: 0; }
    .body { flex: 1; padding: 12px 16px; }
    .row { display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px dotted #A7C957; }
    .row:last-child { border-bottom: none; }
    .box { color: #386641; font-size: 18px; line-height: 1; flex-shrink: 0; }
    .title { flex: 1; font-size: 15px; }
    .row.done .title { color: #6A994E; text-decoration: line-through; }
    .when { color: #6A994E; font-size: 13px; }
    .note { color: #6A994E; font-size: 13px; margin: 2px 0 2px 28px; }
    .reminder-box { display: block; background: #FAF7EC; border: 2px solid #386641; border-radius: 16px; padding: 12px 16px; margin-bottom: 14px; min-height: 130px; }
    .reminder-title { color: #386641; font-weight: bold; font-size: 15px; letter-spacing: 2px; margin-bottom: 6px; }
    .footer { margin-top: 8px; color: #A7C957; font-size: 12px; }
  </style></head><body>
    <h1>${escapeHtml(t(lang, "toDoList"))}</h1>
    <div class="week-line">${escapeHtml(weekLine)}</div>
    <div class="done-line">${summary.done} of ${summary.total} done</div>
    ${note ? `<div class="note-line">${escapeHtml(note)}</div>` : ""}
    ${mainSection}
    ${gridSections ? `<div class="grid">${gridSections}</div>` : ""}
    ${reminderBox}
    <div class="footer">Weekwise — ${new Date().toLocaleDateString(localeFor(lang))}</div>
  </body></html>`;
}
