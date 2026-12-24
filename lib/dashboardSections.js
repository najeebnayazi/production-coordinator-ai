// Pure logic for the Dashboard's "Updates" / "Prep" sections. No DB access —
// callers pass in the latest import's items, the done rows
// (getScheduleDoneMap()), and today (getToday()).

import { formatShortDate } from "@/lib/scheduleChanges";
import { addDays, toDateString } from "@/lib/scheduleGrid";
import { nextWorkingDays } from "@/lib/workingDays";
import { buildDoneSet, isItemDone, itemKey } from "@/lib/scheduleStatus";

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

// When a matching review session has notes, this is what "merging" means
// in practice: the plain "delivered"/"notes in" phrasing is replaced with
// the note count and review status, so the schedule item and the
// session's state read as one line instead of two separate ones. Done
// items are grouped by when they happened (done_at), not their due date,
// so the due date is no longer implied by the group — it's spelled out.
function doneText(item) {
  const base = item.reviewSession
    ? `${fullLabel(item)} ${reviewStatusSuffix(item.reviewSession)}`
    : `${fullLabel(item)} ${doneVerb(item)}`;
  return `${base}, due ${formatShortDate(item.due_date)}`;
}

function reviewStatusSuffix({ noteCount, status }) {
  const statusText = status === "reviewed" ? "reviewed" : "review pending";
  return `in · ${noteCount} note${noteCount === 1 ? "" : "s"} · ${statusText}`;
}

function dueTodayText(item) {
  return `${fullLabel(item)} due today`;
}

// { lastSevenOpen, lastSevenDone, todayItems, todayDone, nextSevenDays }
// for the Dashboard's single "Updates" card. Open items group by due date
// (lastSevenOpen/todayItems); done items group by when they happened —
// done_at — not when they were due (lastSevenDone/todayDone), and drop out
// of nextSevenDays entirely once done, since there's nothing left to do.
export function buildUpdates(items, doneRows, today) {
  const doneSet = buildDoneSet(doneRows);
  const doneAtByKey = new Map(doneRows.map((row) => [itemKey(row), row.done_at]));
  const todayStr = toDateString(today);
  const windowStartStr = toDateString(addDays(today, -WINDOW_DAYS));

  // null | "today" | "lastSeven" — which done group this item's done_at
  // falls into, or null if it happened further back than the window shows.
  function doneGroup(item) {
    const doneAt = doneAtByKey.get(itemKey(item));
    if (!doneAt) return null;
    const doneDateStr = doneAt.slice(0, 10);
    if (doneDateStr === todayStr) return "today";
    if (doneDateStr < todayStr && doneDateStr >= windowStartStr) return "lastSeven";
    return null;
  }

  const inLastSevenDue = (item) => item.due_date < todayStr && item.due_date >= windowStartStr;

  const lastSevenOpen = items
    .filter((item) => inLastSevenDue(item) && !isItemDone(doneSet, item))
    .sort((a, b) => b.due_date.localeCompare(a.due_date));

  const lastSevenDone = items
    .filter((item) => isItemDone(doneSet, item) && doneGroup(item) === "lastSeven")
    .sort((a, b) => b.due_date.localeCompare(a.due_date));

  const todayItems = items.filter(
    (item) => item.due_date === todayStr && !isItemDone(doneSet, item)
  );

  const todayDone = items
    .filter((item) => isItemDone(doneSet, item) && doneGroup(item) === "today")
    .sort((a, b) => b.due_date.localeCompare(a.due_date));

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
    const dayItems = items.filter((item) => item.due_date === dateStr && !isItemDone(doneSet, item));
    if (dayItems.length > 0) {
      nextSevenDays.push({
        dateStr,
        label: formatShortDate(dateStr),
        items: dayItems.map((item) => ({ ...item, atRisk: atRiskEpisodes.has(item.episode) })),
      });
    }
    current = addDays(current, 1);
  }

  return { lastSevenOpen, lastSevenDone, todayItems, todayDone, nextSevenDays };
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

  const todayLines = [...data.todayItems.map(dueTodayText), ...data.todayDone.map(doneText)];
  if (todayLines.length > 0) {
    blocks.push(`Today:\n${todayLines.map((line) => `- ${line}`).join("\n")}`);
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
