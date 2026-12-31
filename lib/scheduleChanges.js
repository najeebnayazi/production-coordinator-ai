// Pure comparison/formatting logic for schedule change alerts — no DB
// access here, so this can run on either the server or the client.

function itemKey(item) {
  return `${item.episode}|${item.department}|${item.milestone}|${item.type}`;
}

// Compares two full item sets (from consecutive imports) and returns every
// moved/added/removed deadline. Items with no change are left out.
export function diffScheduleItems(oldItems, newItems) {
  const oldMap = new Map(oldItems.map((item) => [itemKey(item), item]));
  const newMap = new Map(newItems.map((item) => [itemKey(item), item]));

  const changes = [];

  for (const [key, newItem] of newMap) {
    const oldItem = oldMap.get(key);
    if (!oldItem) {
      changes.push({
        episode: newItem.episode,
        department: newItem.department,
        milestone: newItem.milestone,
        type: newItem.type,
        changeType: "added",
        oldDate: null,
        newDate: newItem.due_date,
      });
    } else if (oldItem.due_date !== newItem.due_date) {
      changes.push({
        episode: newItem.episode,
        department: newItem.department,
        milestone: newItem.milestone,
        type: newItem.type,
        changeType: "moved",
        oldDate: oldItem.due_date,
        newDate: newItem.due_date,
      });
    }
  }

  for (const [key, oldItem] of oldMap) {
    if (!newMap.has(key)) {
      changes.push({
        episode: oldItem.episode,
        department: oldItem.department,
        milestone: oldItem.milestone,
        type: oldItem.type,
        changeType: "removed",
        oldDate: oldItem.due_date,
        newDate: null,
      });
    }
  }

  return changes;
}

// Groups a delivery and its notes deadline into one display line when both
// changed the same way (both moved, both added, or both removed). Expects
// DB-row-shaped changes (snake_case, with an id). Takes a list of raw
// schedule_changes rows and returns display-ready grouped entries.
export function groupScheduleChanges(changes) {
  const byGroup = new Map();

  for (const change of changes) {
    const key = `${change.episode}|${change.department}|${change.milestone}`;
    if (!byGroup.has(key)) byGroup.set(key, []);
    byGroup.get(key).push(change);
  }

  const grouped = [];

  for (const group of byGroup.values()) {
    const delivery = group.find((c) => c.type === "delivery");
    const notes = group.find((c) => c.type === "notes");

    if (delivery && notes && delivery.change_type === notes.change_type) {
      grouped.push({
        episode: delivery.episode,
        department: delivery.department,
        milestone: delivery.milestone,
        changeType: delivery.change_type,
        oldDate: delivery.old_date,
        newDate: delivery.new_date,
        groupedWithNotes: true,
        changeIds: [delivery.id, notes.id],
      });
    } else {
      for (const change of group) {
        grouped.push({
          episode: change.episode,
          department: change.department,
          milestone: change.milestone,
          changeType: change.change_type,
          oldDate: change.old_date,
          newDate: change.new_date,
          groupedWithNotes: false,
          changeIds: [change.id],
        });
      }
    }
  }

  return grouped;
}

// The earlier of old/new date — used to sort changes by how soon they matter.
export function nearestDate(change) {
  if (change.oldDate && change.newDate) {
    return change.oldDate < change.newDate ? change.oldDate : change.newDate;
  }
  return change.oldDate ?? change.newDate;
}

export function sortByNearestDate(changes) {
  return [...changes].sort((a, b) => nearestDate(a).localeCompare(nearestDate(b)));
}

// "Wed 6 Jan" — weekday + day + month, no year, no locale-dependent comma.
export function formatShortDate(dateStr) {
  const date = new Date(`${dateStr}T00:00:00`);
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  const month = date.toLocaleDateString("en-GB", { month: "short" });
  return `${weekday} ${date.getDate()} ${month}`;
}

// "Thursday, 17 December" — the Dashboard header's full date, no year.
export function formatFullDate(dateStrOrDate) {
  const date = typeof dateStrOrDate === "string" ? new Date(`${dateStrOrDate}T00:00:00`) : dateStrOrDate;
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long" });
  const day = date.getDate();
  const month = date.toLocaleDateString("en-GB", { month: "long" });
  return `${weekday}, ${day} ${month}`;
}

// "Fri 18" — weekday + day only, no month. Used by the Production updates
// "Coming up" group, where every item in the list already shares a month.
export function formatWeekdayDay(dateStr) {
  const date = new Date(`${dateStr}T00:00:00`);
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  return `${weekday} ${date.getDate()}`;
}

// "8:40 am" — just the time, for a sentence where the date is already
// implied by context (e.g. "review at 8:40 am" under a "Today" heading).
// Accepts either a "YYYY-MM-DD HH:MM:SS" (SQL) or "YYYY-MM-DDTHH:MM:SS"
// (local datetime) string — both have HH:MM at characters 11-16.
export function formatTimeOnly(dateTimeStr) {
  const [hourStr, minuteStr] = dateTimeStr.slice(11, 16).split(":");
  let hour = Number(hourStr);
  const ampm = hour >= 12 ? "pm" : "am";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${minuteStr} ${ampm}`;
}

// "Thu 17 Dec, 8:40 am" — this app's one date-with-time format, used
// wherever a date needs a time attached and isn't already implied by
// surrounding context.
export function formatShortDateTime(dateTimeStr) {
  return `${formatShortDate(dateTimeStr.slice(0, 10))}, ${formatTimeOnly(dateTimeStr)}`;
}

// "today, 8:40 am" when the timestamp's date is today, else the full
// "Thu 17 Dec, 8:40 am" — used for "prepared"/"checked" timestamps
// (flags, follow-ups) across the session page. The "today" comparison
// uses the real clock, not the app's demo-date override: these
// timestamps are themselves always stored via SQLite's CURRENT_TIMESTAMP
// (real time), so comparing them against real "today" is what stays
// internally consistent, even though every other "today" in this app
// goes through the demo-date-aware getToday().
export function formatPreparedWhen(dateTimeStr) {
  if (!dateTimeStr) return null;
  const todayStr = new Date().toISOString().slice(0, 10);
  return dateTimeStr.slice(0, 10) === todayStr
    ? `today, ${formatTimeOnly(dateTimeStr)}`
    : formatShortDateTime(dateTimeStr);
}

// True if the given date falls within today through 6 days from now.
// todayDateStr comes from getToday() (lib/today.js) via the caller, so
// every "this week" check in the app agrees on what day it is.
export function isThisWeek(dateStr, todayDateStr) {
  const date = new Date(`${dateStr}T00:00:00`);
  const today = new Date(`${todayDateStr}T00:00:00`);
  const diffDays = Math.round((date - today) / 86400000);
  return diffDays >= 0 && diffDays <= 6;
}

// True when a change's old and new dates are both already behind today —
// an "added"/"removed" change (with a null date on one side) is never past
// by this rule. Used to leave stale moves out of the Dashboard's digest;
// they stay visible on the Master Schedule page's own change list.
export function isPastChange(change, todayDateStr) {
  return Boolean(
    change.old_date &&
      change.new_date &&
      change.old_date < todayDateStr &&
      change.new_date < todayDateStr
  );
}

export function changeIsThisWeek(change, todayDateStr) {
  return [change.oldDate, change.newDate].some(
    (date) => date && isThisWeek(date, todayDateStr)
  );
}

export function moveDirection(change) {
  return change.newDate > change.oldDate ? "moved later" : "moved earlier";
}
