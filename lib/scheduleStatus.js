// Pure status logic shared by the dashboard and the grid. No DB access —
// callers pass in the done rows (from getScheduleDoneMap()) and today's
// date string (from getToday()).

export function itemKey(item) {
  return `${item.episode}|${item.department}|${item.milestone}|${item.type}`;
}

export function buildDoneSet(doneRows) {
  return new Set(doneRows.map((row) => itemKey(row)));
}

export function isItemDone(doneSet, item) {
  return doneSet.has(itemKey(item));
}

// "done" | "due_today" | "late" | "upcoming"
export function deadlineStatus(item, doneSet, todayStr) {
  if (isItemDone(doneSet, item)) return "done";
  if (item.due_date === todayStr) return "due_today";
  if (item.due_date < todayStr) return "late";
  return "upcoming";
}
