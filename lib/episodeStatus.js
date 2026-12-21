// Pure logic for the Master Schedule page's Status board — one row per
// episode, one column per department plus a Final summary. No DB access —
// callers pass in the latest import's items, the done rows
// (getScheduleDoneMap()), and today's date string (getToday()).

import { DEPARTMENTS } from "@/lib/constants";
import { formatShortDate, isThisWeek } from "@/lib/scheduleChanges";
import { buildDoneSet, isItemDone, deadlineStatus } from "@/lib/scheduleStatus";

function itemLabel(item) {
  return `${item.milestone}${item.type === "notes" ? " notes" : ""}`;
}

function cellWhen(dueDate, todayStr) {
  return dueDate === todayStr ? "today" : formatShortDate(dueDate);
}

// { kind: "done" } | { kind: "muted" | "open", text, color?, item } | null
// (null only if this department genuinely has no deadlines for this
// episode, which shouldn't happen with a well-formed import).
function buildDepartmentCell(deptItems, doneSet, todayStr) {
  if (deptItems.length === 0) return null;

  const doneCount = deptItems.filter((item) => isItemDone(doneSet, item)).length;
  if (doneCount === deptItems.length) {
    return { kind: "done" };
  }

  const earliest = deptItems
    .filter((item) => !isItemDone(doneSet, item))
    .sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
  const text = `${itemLabel(earliest)} · ${cellWhen(earliest.due_date, todayStr)}`;

  // Nothing started yet, and this deadline hasn't come up yet either —
  // there's nothing urgent to flag, so it's muted rather than colored.
  if (doneCount === 0 && earliest.due_date > todayStr) {
    return { kind: "muted", text, item: earliest };
  }

  let color;
  if (earliest.due_date < todayStr) color = "red";
  else if (isThisWeek(earliest.due_date, todayStr)) color = "amber";
  else color = "plain";

  return { kind: "open", text, color, item: earliest };
}

// One entry per episode (ascending): { episode, departments, final }.
// `departments[department]` is { cell, items } — `items` is every
// deadline in that department for this episode, each with its status
// (buildDepartmentCell's "earliest open" math duplicated via `deadlineStatus`
// for the hover list, which needs every item's status, not just the one).
// `final` is { lastDeliveryDate, atRisk }.
export function buildEpisodeStatusBoard(items, doneRows, todayStr) {
  const doneSet = buildDoneSet(doneRows);
  const episodes = [...new Set(items.map((item) => item.episode))].sort();

  return episodes.map((episode) => {
    const episodeItems = items.filter((item) => item.episode === episode);

    const departments = {};
    for (const department of DEPARTMENTS) {
      const deptItems = episodeItems.filter((item) => item.department === department);
      departments[department] = {
        cell: buildDepartmentCell(deptItems, doneSet, todayStr),
        items: deptItems
          .map((item) => ({ ...item, status: deadlineStatus(item, doneSet, todayStr) }))
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      };
    }

    const deliveryDates = episodeItems
      .filter((item) => item.type === "delivery")
      .map((item) => item.due_date);
    const lastDeliveryDate =
      deliveryDates.length > 0 ? deliveryDates.reduce((max, d) => (d > max ? d : max)) : null;

    const atRisk = episodeItems.some(
      (item) => item.due_date < todayStr && !isItemDone(doneSet, item)
    );

    return { episode, departments, final: { lastDeliveryDate, atRisk } };
  });
}
