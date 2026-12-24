import { connection } from "next/server";
import {
  isVercel,
  getLatestScheduleImport,
  getScheduleItemsForImport,
  getUnseenScheduleChanges,
  getScheduleDoneMap,
  getMeetingsMap,
  getAllSessionsSummary,
  getNotesForSession,
  getResponsesForSession,
  getFollowupsForSession,
} from "@/lib/db";
import { getToday, getTodayDateString } from "@/lib/today";
import { buildUpdates, buildPrepItems } from "@/lib/dashboardSections";
import { computeReviewStatus } from "@/lib/reviewStatus";
import { meetingKey } from "@/lib/notesReviewCall";
import DashboardMain from "@/components/dashboard-main";

// Reads live data (today's date, whether a schedule exists) on every
// request — never statically cached from build time.
export const instant = false;

function formatToday(today) {
  const weekday = today.toLocaleDateString("en-GB", { weekday: "long" });
  const dayMonth = today.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return `${weekday}, ${dayMonth}`;
}

function sessionInfoKey(episode, department, milestone) {
  return `${episode}|${department}|${milestone}`;
}

// Every review session that has a milestone set, keyed by
// episode+department+milestone, with its note count, computed review
// status ("pending" | "reviewed" | null for no notes yet), and (when it
// has notes) the date its earliest note arrived. Built once per request —
// notes/responses are only fetched for sessions that have at least one
// note, since getAllSessionsSummary already gives a free count.
function buildSessionInfoMap() {
  const sessions = getAllSessionsSummary().filter((session) => session.milestone);
  const map = new Map();

  for (const session of sessions) {
    const episode = `${session.show_code}_${session.episode_code}`;
    const key = sessionInfoKey(episode, session.department, session.milestone);

    if (session.note_count === 0) {
      map.set(key, {
        sessionId: session.id,
        episode,
        department: session.department,
        milestone: session.milestone,
        noteCount: 0,
        status: null,
        notesInDate: null,
      });
      continue;
    }

    const notes = getNotesForSession(session.id);
    const responses = getResponsesForSession(session.id);
    const earliestNoteAt = notes.reduce(
      (min, note) => (note.created_at < min ? note.created_at : min),
      notes[0].created_at
    );

    map.set(key, {
      sessionId: session.id,
      episode,
      department: session.department,
      milestone: session.milestone,
      noteCount: notes.length,
      status: computeReviewStatus(notes, responses, session.reviewed_at),
      notesInDate: earliestNoteAt.slice(0, 10),
    });
  }

  return map;
}

// Attaches the matching review session's id (for Story 4's "Set up call"
// dialog agenda link) and, when that session has notes, a `reviewSession`
// summary ({ noteCount, status, notesInDate }) the Updates/Prep UI uses to
// merge the session's state into the schedule item instead of listing it
// twice.
function withReviewSessionInfo(item, sessionInfoMap) {
  if (item.type !== "notes") return item;

  const info = sessionInfoMap.get(sessionInfoKey(item.episode, item.department, item.milestone));

  return {
    ...item,
    reviewSessionId: info?.sessionId ?? null,
    reviewSession:
      info && info.noteCount > 0
        ? { noteCount: info.noteCount, status: info.status, notesInDate: info.notesInDate }
        : null,
  };
}

function attachReviewInfoToNextSevenDays(nextSevenDays, sessionInfoMap) {
  return nextSevenDays.map((day) => ({
    ...day,
    items: day.items.map((item) => withReviewSessionInfo(item, sessionInfoMap)),
  }));
}

// A review-pending session whose schedule deadline isn't already in the
// window-based Prep list (e.g. its due date has passed, or it's further
// out than the next-3-working-days window) still needs a review call —
// this fills that gap, deduplicated against `existingKeys` so a session
// covered by the schedule-based list is never added twice.
function buildSessionBasedPrepItems(sessionInfoMap, existingKeys, meetingKeys, items) {
  const extra = [];

  for (const info of sessionInfoMap.values()) {
    if (info.status !== "pending") continue;

    const key = sessionInfoKey(info.episode, info.department, info.milestone);
    if (existingKeys.has(key)) continue;

    const hasMeeting = meetingKeys.has(
      meetingKey({ type: "notes_review", episode: info.episode, department: info.department, milestone: info.milestone })
    );
    if (hasMeeting) continue;

    const scheduleMatch = items.find(
      (item) =>
        item.type === "notes" &&
        item.episode === info.episode &&
        item.department === info.department &&
        item.milestone === info.milestone
    );

    extra.push({
      episode: info.episode,
      department: info.department,
      milestone: info.milestone,
      type: "notes",
      due_date: scheduleMatch?.due_date ?? null,
      reviewSessionId: info.sessionId,
      reviewSession: { noteCount: info.noteCount, status: info.status, notesInDate: info.notesInDate },
    });
  }

  return extra;
}

// One group per reviewed session pass that still has something to show:
// its "add notes to Flow" item (unless already done), a "Prepare
// follow-ups" prompt (if never run), or its not-yet-done AI follow-ups
// (if it has run). A group with nothing left to show is left out
// entirely — Follow-ups only ever shows outstanding work.
function buildFollowUpGroups() {
  const sessions = getAllSessionsSummary().filter((session) => session.milestone);
  const groups = [];

  for (const session of sessions) {
    if (session.note_count === 0) continue;

    const notes = getNotesForSession(session.id);
    const responses = getResponsesForSession(session.id);
    const status = computeReviewStatus(notes, responses, session.reviewed_at);
    if (status !== "reviewed") continue;

    const followups = session.followups_prepared_at
      ? getFollowupsForSession(session.id).filter((followup) => !followup.done_at)
      : [];

    const flowDone = Boolean(session.flow_added_at);
    const followupsPrepared = Boolean(session.followups_prepared_at);
    if (flowDone && followupsPrepared && followups.length === 0) continue;

    groups.push({
      sessionId: session.id,
      episode: `${session.show_code}_${session.episode_code}`,
      department: session.department,
      milestone: session.milestone,
      flowDone,
      followupsPrepared,
      followups,
    });
  }

  return groups;
}

export default async function DashboardPage() {
  await connection();

  if (isVercel) {
    return (
      <div className="flex flex-1 items-center justify-center p-16">
        <p className="text-text-secondary">Demo mode: no local database</p>
      </div>
    );
  }

  const importInfo = getLatestScheduleImport();
  const hasSchedule = Boolean(importInfo);
  const items = importInfo ? getScheduleItemsForImport(importInfo.id) : [];
  const doneRows = getScheduleDoneMap();
  const unseenChanges = getUnseenScheduleChanges();
  const meetings = getMeetingsMap();

  const today = getToday();
  const todayDateStr = getTodayDateString();

  const sessionInfoMap = buildSessionInfoMap();
  const meetingKeys = new Set(meetings.map((meeting) => meetingKey(meeting)));

  const updates = buildUpdates(items, doneRows, today);
  const lastSevenOpen = updates.lastSevenOpen.map((item) => withReviewSessionInfo(item, sessionInfoMap));
  const lastSevenDone = updates.lastSevenDone.map((item) => withReviewSessionInfo(item, sessionInfoMap));
  const todayItems = updates.todayItems.map((item) => withReviewSessionInfo(item, sessionInfoMap));
  const todayDone = updates.todayDone.map((item) => withReviewSessionInfo(item, sessionInfoMap));
  const nextSevenDays = attachReviewInfoToNextSevenDays(updates.nextSevenDays, sessionInfoMap);

  const scheduleBasedPrepItems = buildPrepItems(items, today).map((item) =>
    withReviewSessionInfo(item, sessionInfoMap)
  );
  const existingPrepKeys = new Set(
    scheduleBasedPrepItems.map((item) => sessionInfoKey(item.episode, item.department, item.milestone))
  );
  const sessionBasedPrepItems = buildSessionBasedPrepItems(
    sessionInfoMap,
    existingPrepKeys,
    meetingKeys,
    items
  );

  // Once a pass is reviewed there's nothing left to prep — drop it
  // whether it came from the schedule window or the session merge above.
  // A review-pending item whose deadline has already passed is "overdue"
  // — sorted first, then upcoming items soonest-due first (undated items
  // last, since there's nothing to sort them by).
  const prepItems = [...scheduleBasedPrepItems, ...sessionBasedPrepItems]
    .filter((item) => item.reviewSession?.status !== "reviewed")
    .map((item) => ({
      ...item,
      overdue: Boolean(
        item.due_date && item.reviewSession?.status === "pending" && item.due_date < todayDateStr
      ),
    }))
    .sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      if (!a.due_date && !b.due_date) return 0;
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      return a.due_date.localeCompare(b.due_date);
    });

  const followUpGroups = buildFollowUpGroups();

  return (
    <DashboardMain
      hasSchedule={hasSchedule}
      todayLabel={formatToday(today)}
      todayDateStr={todayDateStr}
      initialLastSevenOpen={lastSevenOpen}
      initialLastSevenDone={lastSevenDone}
      initialTodayItems={todayItems}
      initialTodayDone={todayDone}
      nextSevenDays={nextSevenDays}
      prepItems={prepItems}
      initialFollowUpGroups={followUpGroups}
      initialMeetings={meetings}
      unseenChanges={unseenChanges}
    />
  );
}
