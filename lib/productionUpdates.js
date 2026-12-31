// Pure logic for the Dashboard's "Production updates" card (Sprint 3,
// Story 6) — plain sentences a coordinator can read out or paste into
// Slack. No DB access — the caller passes in the latest import's items,
// the done rows, today's date string, the previous working day's date
// string, and the meetings map.

import { formatWeekdayDay, formatTimeOnly } from "@/lib/scheduleChanges";
import { buildDoneSet, isItemDone, itemKey } from "@/lib/scheduleStatus";
import { meetingKey } from "@/lib/notesReviewCall";

const COMING_UP_WINDOW_DAYS = 7;

function daysBetween(aStr, bStr) {
  const a = new Date(`${aStr}T00:00:00`);
  const b = new Date(`${bStr}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

// { sinceYesterday, today, needsAttention, comingUp } — each a list of
// plain sentence strings, in the order they should display. Empty
// groups are left as empty arrays; the caller decides whether to render
// a group (and its "Needs attention" heading) at all.
export function buildProductionUpdates({ items, doneRows, todayStr, previousWorkingDayStr, meetingsByKey }) {
  const doneSet = buildDoneSet(doneRows);
  const doneAtByKey = new Map(doneRows.map((row) => [itemKey(row), row.done_at]));

  const sinceYesterday = [];
  const today = [];
  const needsAttention = [];
  const comingUp = [];

  for (const item of items) {
    const done = isItemDone(doneSet, item);
    const doneAt = doneAtByKey.get(itemKey(item));
    const doneDateStr = doneAt ? doneAt.slice(0, 10) : null;

    if (done && doneDateStr === previousWorkingDayStr) {
      sinceYesterday.push(
        item.type === "delivery"
          ? `${item.department} delivered ${item.episode} ${item.milestone}.`
          : `Notes are in for ${item.episode} ${item.department} ${item.milestone}.`
      );
    }

    if (item.type === "delivery" && item.due_date === todayStr) {
      today.push(`${item.department} delivers ${item.episode} ${item.milestone}.`);
    }

    if (item.type === "notes" && done && doneDateStr === todayStr) {
      const early = item.due_date > todayStr ? daysBetween(todayStr, item.due_date) : 0;

      if (early > 0) {
        const earlyText = early === 1 ? "a day" : `${early} days`;
        today.push(`Notes for ${item.episode} ${item.department} ${item.milestone} came in ${earlyText} early.`);
      } else {
        const meeting = meetingsByKey.get(
          meetingKey({
            type: "notes_review",
            episode: item.episode,
            department: item.department,
            milestone: item.milestone,
          })
        );
        const reviewClause =
          meeting && meeting.start.slice(0, 10) === todayStr ? `; review at ${formatTimeOnly(meeting.start)}` : "";
        today.push(`Notes are in for ${item.episode} ${item.department} ${item.milestone}${reviewClause}.`);
      }
    }

    if (item.due_date < todayStr && !done) {
      const daysLate = daysBetween(item.due_date, todayStr);
      needsAttention.push(
        item.type === "notes"
          ? `Notes for ${item.episode} ${item.department} ${item.milestone} are ${daysLate} day${daysLate === 1 ? "" : "s"} late.`
          : `${item.episode} ${item.department} ${item.milestone} delivery is ${daysLate} day${daysLate === 1 ? "" : "s"} late.`
      );
    }

    if (item.type === "delivery" && item.due_date > todayStr && !done) {
      const daysAhead = daysBetween(todayStr, item.due_date);
      if (daysAhead <= COMING_UP_WINDOW_DAYS) {
        comingUp.push({
          dateStr: item.due_date,
          text: `${formatWeekdayDay(item.due_date)}: ${item.department} delivers ${item.episode} ${item.milestone}.`,
        });
      }
    }
  }

  comingUp.sort((a, b) => a.dateStr.localeCompare(b.dateStr));

  return { sinceYesterday, today, needsAttention, comingUp: comingUp.map((c) => c.text) };
}

// Plain text with "- " bullets, blank line between groups — ready to
// paste into Slack. Empty groups are left out.
export function formatProductionUpdatesText(data) {
  const blocks = [];

  if (data.sinceYesterday.length > 0) {
    blocks.push(`Since yesterday:\n${data.sinceYesterday.map((line) => `- ${line}`).join("\n")}`);
  }
  if (data.today.length > 0) {
    blocks.push(`Today:\n${data.today.map((line) => `- ${line}`).join("\n")}`);
  }
  if (data.needsAttention.length > 0) {
    blocks.push(`Needs attention:\n${data.needsAttention.map((line) => `- ${line}`).join("\n")}`);
  }
  if (data.comingUp.length > 0) {
    blocks.push(`Coming up:\n${data.comingUp.map((line) => `- ${line}`).join("\n")}`);
  }

  return blocks.join("\n\n");
}
