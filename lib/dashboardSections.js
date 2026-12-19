// Pure logic for the Dashboard's "Updates" / "Prep" sections. No DB access —
// callers pass in the latest import's items, the done rows
// (getScheduleDoneMap()), and today (getToday()).

import { formatShortDate } from "@/lib/scheduleChanges";
import { addDays, toDateString } from "@/lib/scheduleGrid";
import { nextWorkingDays } from "@/lib/workingDays";
import { buildDoneSet, isItemDone } from "@/lib/scheduleStatus";

const WINDOW_DAYS = 7;

// "PWK_104 Animation Blocking" / "PWK_102 Animation Pass 1 notes"
function fullLabel(item) {
  const base = `${item.episode} ${item.department} ${item.milestone}`;
  return item.type === "notes" ? `${base} notes` : base;
}

function doneVerb(item) {
  return item.type === "notes" ? "in" : "delivered";
}

function lateText(item) {
  return `${fullLabel(item)} late (due ${formatShortDate(item.due_date)})`;
}

function doneText(item) {
  return `${fullLabel(item)} ${doneVerb(item)}`;
}

function dueTodayText(item) {
  return `${fullLabel(item)} due today`;
}

// { lastSevenOpen, lastSevenDone, todayItems, nextSevenDays } for the
// Dashboard's single "Updates" card. lastSevenOpen/lastSevenDone/todayItems
// are full item rows (so the UI can attach Delivered/Notes in buttons);
// nextSevenDays is grouped by date with each item tagged `atRisk` when its
// episode has any other open (not done) late deadline.
export function buildUpdates(items, doneRows, today) {
  const doneSet = buildDoneSet(doneRows);
  const todayStr = toDateString(today);
  const windowStartStr = toDateString(addDays(today, -WINDOW_DAYS));

  const inLastSeven = (item) => item.due_date < todayStr && item.due_date >= windowStartStr;

  const lastSevenOpen = items
    .filter((item) => inLastSeven(item) && !isItemDone(doneSet, item))
    .sort((a, b) => b.due_date.localeCompare(a.due_date));

  const lastSevenDone = items
    .filter((item) => inLastSeven(item) && isItemDone(doneSet, item))
    .sort((a, b) => b.due_date.localeCompare(a.due_date));

  const todayItems = items.filter(
    (item) => item.due_date === todayStr && !isItemDone(doneSet, item)
  );

  // Any open late item anywhere (not just within the 7-day window — an
  // older backlog item still visible on the grid should still count) marks
  // its episode "at risk" for the Next 7 days list.
  const atRiskEpisodes = new Set(
    items
      .filter((item) => item.due_date < todayStr && !isItemDone(doneSet, item))
      .map((item) => item.episode)
  );

  const nextSevenDays = [];
  const windowEnd = addDays(today, WINDOW_DAYS);
  let current = addDays(today, 1);
  while (current <= windowEnd) {
    const dateStr = toDateString(current);
    const dayItems = items.filter((item) => item.due_date === dateStr);
    if (dayItems.length > 0) {
      nextSevenDays.push({
        dateStr,
        label: formatShortDate(dateStr),
        items: dayItems.map((item) => ({ ...item, atRisk: atRiskEpisodes.has(item.episode) })),
      });
    }
    current = addDays(current, 1);
  }

  return { lastSevenOpen, lastSevenDone, todayItems, nextSevenDays };
}

// Plain text with "- " bullets, blank line between groups — ready to paste
// into Slack. Open items in the last-7-days window go in as "late"; the
// collapsed done line expands into its individual items. Empty groups are
// left out.
export function formatUpdatesText(data) {
  const blocks = [];

  const lastSevenLines = [
    ...data.lastSevenOpen.map(lateText),
    ...data.lastSevenDone.map(doneText),
  ];
  if (lastSevenLines.length > 0) {
    blocks.push(`Last 7 days:\n${lastSevenLines.map((line) => `- ${line}`).join("\n")}`);
  }

  if (data.todayItems.length > 0) {
    blocks.push(`Today:\n${data.todayItems.map((item) => `- ${dueTodayText(item)}`).join("\n")}`);
  }

  if (data.nextSevenDays.length > 0) {
    const lines = data.nextSevenDays.map((day) => {
      const itemText = day.items
        .map((item) => `${fullLabel(item)}${item.atRisk ? " (at risk)" : ""}`)
        .join(", ");
      return `${day.label}: ${itemText}`;
    });
    blocks.push(`Next 7 days:\n${lines.map((line) => `- ${line}`).join("\n")}`);
  }

  return blocks.join("\n\n");
}

// Notes deadlines in the next 3 working days (today excluded).
export function buildPrepItems(items, today, workingDaysCount = 3) {
  const days = nextWorkingDays(today, workingDaysCount).map(toDateString);
  const dayStrs = new Set(days);

  return items
    .filter((item) => item.type === "notes" && dayStrs.has(item.due_date))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}
