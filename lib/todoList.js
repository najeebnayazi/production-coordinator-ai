// Pure logic for the Dashboard's "Your to-do list" (Sprint 3, Story 6). No
// DB access — the caller passes in the latest import's schedule items, the
// done rows, today's date string, every review session pass that has
// notes (as `sessionsInfo`, shaped by app/page.js), and the meetings map.

import { formatShortDate, formatShortDateTime } from "@/lib/scheduleChanges";
import { buildDoneSet, isItemDone } from "@/lib/scheduleStatus";
import { meetingKey } from "@/lib/notesReviewCall";

const LATER_WINDOW_DAYS = 7;

function daysBetween(aStr, bStr) {
  const a = new Date(`${aStr}T00:00:00`);
  const b = new Date(`${bStr}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

function fullLabel(episode, department, milestone) {
  return `${episode} ${department} ${milestone}`;
}

function sessionKey(episode, department, milestone) {
  return `${episode}|${department}|${milestone}`;
}

// A to-do item's stable dismissal identity — what persists across
// reloads, and what a schedule change invalidates. For kinds tied to a
// real schedule deadline (chase/confirm/later-this-week booking), the
// due_date is part of the identity: a re-import that moves the deadline
// gives the item a new due_date, so an old dismissal no longer matches
// and the item reappears, exactly like a genuinely new deadline would.
// For session-driven kinds (an already-arrived review's booking prompt,
// or its Flow entry), there's no such deadline to key off — dueDate is
// left blank so the dismissal just tracks the milestone itself.
export function dismissalIdentity(item) {
  if (item.kind === "flow") {
    return { kind: "flow", episode: item.episode, department: item.department, milestone: item.milestoneName, dueDate: "" };
  }
  if (item.kind === "book-call" || item.kind === "edit-call") {
    const kind = item.reviewSessionId == null ? "book-call-later" : "review-booking";
    return {
      kind,
      episode: item.episode,
      department: item.department,
      milestone: item.milestoneName,
      dueDate: kind === "book-call-later" ? item.dueDate : "",
    };
  }
  return {
    kind: item.kind,
    episode: item.episode,
    department: item.department,
    milestone: item.milestoneName,
    dueDate: item.dueDate,
  };
}

export function dismissalKeyString({ kind, episode, department, milestone, dueDate }) {
  return `${kind}|${episode}|${department}|${milestone}|${dueDate}`;
}

// { overdue: [...], today: [...], laterThisWeek: [...], dismissed: [...] }
// — each item is { key, kind, department, verb, label, detail, dueToday,
// episode, milestoneName, dueDate, reviewSessionId, meeting }. `dueDate`
// is always a real schedule due_date — used to default the "Book call"
// dialog's date, and (for items without one, like "reviewed, not in
// Flow") just set to today. A dismissed item keeps its normal shape plus
// `originalGroup` ("overdue" | "today" | "laterThisWeek"), so restoring
// it knows where it belongs. `dismissals` is the raw todo_dismissals
// rows from getTodoDismissals().
export function buildToDoGroups({ items, doneRows, todayStr, sessionsInfo, meetingsByKey, dismissals = [] }) {
  const doneSet = buildDoneSet(doneRows);
  const overdue = [];
  const today = [];
  const laterThisWeek = [];

  for (const item of items) {
    const done = isItemDone(doneSet, item);

    if (item.due_date < todayStr && !done) {
      const daysLate = daysBetween(item.due_date, todayStr);
      const detail = `${daysLate} day${daysLate === 1 ? "" : "s"} late · due ${formatShortDate(item.due_date)}`;

      overdue.push({
        key: `${item.type}|${item.episode}|${item.department}|${item.milestone}`,
        kind: item.type === "notes" ? "chase-notes" : "chase-delivery",
        department: item.department,
        verb: item.type === "notes" ? "Chase notes" : `Chase ${item.department} for delivery`,
        label: fullLabel(item.episode, item.department, item.milestone),
        detail,
        dueToday: false,
        episode: item.episode,
        milestoneName: item.milestone,
        dueDate: item.due_date,
        scheduleType: item.type,
      });
    } else if (item.due_date === todayStr && !done) {
      today.push({
        key: `${item.type}|${item.episode}|${item.department}|${item.milestone}`,
        kind: item.type === "notes" ? "confirm-notes" : "confirm-delivery",
        department: item.department,
        verb: item.type === "notes" ? "Confirm notes received" : `Confirm delivery from ${item.department}`,
        label: fullLabel(item.episode, item.department, item.milestone),
        detail: "Due today",
        dueToday: true,
        episode: item.episode,
        milestoneName: item.milestone,
        dueDate: item.due_date,
        scheduleType: item.type,
      });
    } else if (item.type === "notes" && item.due_date > todayStr) {
      const daysAhead = daysBetween(todayStr, item.due_date);
      if (daysAhead <= LATER_WINDOW_DAYS) {
        const hasMeeting = meetingsByKey.has(
          meetingKey({
            type: "notes_review",
            episode: item.episode,
            department: item.department,
            milestone: item.milestone,
          })
        );
        if (!hasMeeting) {
          laterThisWeek.push({
            key: `book-later|${item.episode}|${item.department}|${item.milestone}`,
            kind: "book-call",
            department: item.department,
            verb: "Book the notes review",
            label: fullLabel(item.episode, item.department, item.milestone),
            detail: `Notes due ${formatShortDate(item.due_date)}`,
            dueToday: false,
            episode: item.episode,
            milestoneName: item.milestone,
            dueDate: item.due_date,
            reviewSessionId: null,
          });
        }
      }
    }
  }

  // A milestone whose notes have already arrived is covered below
  // instead (book-call or flow) — never list it as a later-this-week
  // booking prompt too.
  const hasArrivedNotes = new Set(
    sessionsInfo.filter((info) => info.noteCount > 0).map((info) => sessionKey(info.episode, info.department, info.milestone))
  );
  const filteredLater = laterThisWeek.filter(
    (item) => !hasArrivedNotes.has(sessionKey(item.episode, item.department, item.milestoneName))
  );

  for (const info of sessionsInfo) {
    if (info.noteCount === 0) continue;

    const key = meetingKey({
      type: "notes_review",
      episode: info.episode,
      department: info.department,
      milestone: info.milestone,
    });
    const meeting = meetingsByKey.get(key) ?? null;

    if (info.status === "pending") {
      const notesInToday = info.notesInDateStr === todayStr;
      const group = notesInToday ? today : overdue;

      let detail;
      if (meeting) {
        detail = `Review booked · ${formatShortDateTime(meeting.start)}`;
      } else if (notesInToday) {
        const early =
          info.notesDeadline && info.notesDeadline > todayStr
            ? daysBetween(todayStr, info.notesDeadline)
            : 0;
        const earlyText = early === 1 ? ", a day early" : early > 1 ? `, ${early} days early` : "";
        detail = `${info.noteCount} note${info.noteCount === 1 ? "" : "s"} came in today${earlyText} · no call booked`;
      } else {
        detail = `${info.noteCount} note${info.noteCount === 1 ? "" : "s"} came in ${formatShortDate(info.notesInDateStr)} · no call booked`;
      }

      group.push({
        key: `book-call|${info.sessionId}`,
        kind: meeting ? "edit-call" : "book-call",
        department: info.department,
        verb: "Book the notes review",
        label: fullLabel(info.episode, info.department, info.milestone),
        detail,
        dueToday: false,
        episode: info.episode,
        milestoneName: info.milestone,
        dueDate: info.notesDeadline ?? info.notesInDateStr ?? todayStr,
        reviewSessionId: info.sessionId,
        meeting,
      });
    } else if (info.status === "reviewed" && !info.flowAddedAt) {
      today.push({
        key: `flow|${info.sessionId}`,
        kind: "flow",
        department: info.department,
        verb: "Enter the review notes in Flow",
        label: fullLabel(info.episode, info.department, info.milestone),
        detail: `Reviewed · ${info.noteCount} note${info.noteCount === 1 ? "" : "s"}`,
        dueToday: false,
        episode: info.episode,
        milestoneName: info.milestone,
        dueDate: todayStr,
        reviewSessionId: info.sessionId,
      });
    }
  }

  overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  filteredLater.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const dismissedSet = new Set(
    dismissals.map((d) =>
      dismissalKeyString({ kind: d.kind, episode: d.episode, department: d.department, milestone: d.milestone, dueDate: d.due_date })
    )
  );

  const dismissed = [];
  function partition(list, groupName) {
    const kept = [];
    for (const item of list) {
      if (dismissedSet.has(dismissalKeyString(dismissalIdentity(item)))) {
        dismissed.push({ ...item, originalGroup: groupName });
      } else {
        kept.push(item);
      }
    }
    return kept;
  }

  const keptOverdue = partition(overdue, "overdue");
  const keptToday = partition(today, "today");
  const keptLater = partition(filteredLater, "laterThisWeek");

  return { overdue: keptOverdue, today: keptToday, laterThisWeek: keptLater, dismissed };
}

export function countDueToday(groups) {
  return [...groups.overdue, ...groups.today, ...groups.laterThisWeek].filter(
    (item) => item.dueToday
  ).length;
}

export function countToDo(groups) {
  return groups.overdue.length + groups.today.length + groups.laterThisWeek.length;
}
