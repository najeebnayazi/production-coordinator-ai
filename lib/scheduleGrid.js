// Pure logic for the schedule grid — window math, column/row building. No
// DB access, so this runs the same on the server (initial render) and the
// client (navigation). toDateString lives here (not lib/today.js) so that
// client components can use date math without pulling in lib/db.js (and
// node:sqlite) through lib/today.js's demo-date lookup.

import { DEPARTMENTS } from "@/lib/constants";

const WEEK_DAYS = 7;
const WINDOW_WEEKS = 4;
export const WINDOW_DAYS = WEEK_DAYS * WINDOW_WEEKS;

export function toDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

// Monday of the week containing this date (JS getDay(): 0 = Sunday).
export function mondayOf(date) {
  const day = date.getDay();
  const diff = (day + 6) % 7;
  return addDays(date, -diff);
}

// Default window: Monday of last week through Sunday of the week after
// next — 4 weeks, centred on "this week".
export function defaultWindowStart(today) {
  return addDays(mondayOf(today), -WEEK_DAYS);
}

export function windowEnd(windowStart) {
  return addDays(windowStart, WINDOW_DAYS - 1);
}

// Bounds navigation to the schedule's own date range: the window can't be
// shifted so far that its start is before the first week with data, or
// past the last week with data.
export function clampWindowStart(windowStart, scheduleMinDate, scheduleMaxDate) {
  if (!scheduleMinDate || !scheduleMaxDate) return windowStart;

  const earliest = mondayOf(new Date(`${scheduleMinDate}T00:00:00`));
  const latest = mondayOf(new Date(`${scheduleMaxDate}T00:00:00`));

  if (windowStart < earliest) return earliest;
  if (windowStart > latest) return latest;
  return windowStart;
}

export function canGoEarlier(windowStart, scheduleMinDate) {
  if (!scheduleMinDate) return false;
  return windowStart > mondayOf(new Date(`${scheduleMinDate}T00:00:00`));
}

export function canGoLater(windowStart, scheduleMaxDate) {
  if (!scheduleMaxDate) return false;
  return windowStart < mondayOf(new Date(`${scheduleMaxDate}T00:00:00`));
}

// "7 Dec" — no year, matches the rest of the grid's short date style.
export function formatDayMonth(date) {
  const day = date.getDate();
  const month = date.toLocaleDateString("en-GB", { month: "short" });
  return `${day} ${month}`;
}

export function formatWindowLabel(windowStart) {
  return `${formatDayMonth(windowStart)} – ${formatDayMonth(windowEnd(windowStart))}`;
}

// One entry per day in the window: date string, weekday/day for the
// header, whether it's a weekend or today, and whether to show a month
// label (the first column, or wherever the month changes).
export function buildGridColumns(windowStart, todayDateStr) {
  const columns = [];
  let previousMonth = null;

  for (let i = 0; i < WINDOW_DAYS; i++) {
    const date = addDays(windowStart, i);
    const dateStr = toDateString(date);
    const month = date.toLocaleDateString("en-GB", { month: "short" });
    const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
    const dayOfWeek = date.getDay();

    columns.push({
      dateStr,
      day: date.getDate(),
      weekday,
      month,
      monthChanged: month !== previousMonth,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      isToday: dateStr === todayDateStr,
    });

    previousMonth = month;
  }

  return columns;
}

// Row list: a department header, then one row per milestone that exists
// anywhere in the full schedule for that department (delivery first, then
// its notes row if one exists) — in the order the sheet had them, via
// sort_order. A milestone row is only left out if the department has no
// items for it anywhere in the schedule, never because a window happens
// to show none of its dates.
export function buildGridRows(items) {
  const rows = [];

  for (const department of DEPARTMENTS) {
    const deptItems = items.filter((item) => item.department === department);
    if (deptItems.length === 0) continue;

    rows.push({ kind: "department", key: department, department });

    const firstSortOrder = new Map();
    for (const item of deptItems) {
      const current = firstSortOrder.get(item.milestone);
      if (current === undefined || item.sort_order < current) {
        firstSortOrder.set(item.milestone, item.sort_order);
      }
    }

    const milestones = [...firstSortOrder.entries()]
      .sort((a, b) => a[1] - b[1])
      .map(([milestone]) => milestone);

    for (const milestone of milestones) {
      const hasDelivery = deptItems.some(
        (item) => item.milestone === milestone && item.type === "delivery"
      );
      const hasNotes = deptItems.some(
        (item) => item.milestone === milestone && item.type === "notes"
      );

      if (hasDelivery) {
        rows.push({
          kind: "milestone",
          key: `${department}|${milestone}|delivery`,
          department,
          milestone,
          type: "delivery",
        });
      }
      if (hasNotes) {
        rows.push({
          kind: "milestone",
          key: `${department}|${milestone}|notes`,
          department,
          milestone,
          type: "notes",
        });
      }
    }
  }

  return rows;
}

function cellKey(department, milestone, type, dateStr) {
  return `${department}|${milestone}|${type}|${dateStr}`;
}

// Groups items by (department, milestone, type, date) for O(1) cell
// lookups while rendering the grid.
export function indexItemsByCell(items) {
  const index = new Map();
  for (const item of items) {
    const key = cellKey(item.department, item.milestone, item.type, item.due_date);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(item);
  }
  return index;
}

export function getCellItems(index, department, milestone, type, dateStr) {
  return index.get(cellKey(department, milestone, type, dateStr)) ?? [];
}

export function scheduleDateRange(items) {
  if (items.length === 0) return { min: null, max: null };
  const dates = items.map((item) => item.due_date).sort();
  return { min: dates[0], max: dates[dates.length - 1] };
}
