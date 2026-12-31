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
  getTodoDismissals,
} from "@/lib/db";
import { getToday, getTodayDateString } from "@/lib/today";
import { previousWorkingDay } from "@/lib/workingDays";
import { toDateString } from "@/lib/scheduleGrid";
import { computeReviewStatus } from "@/lib/reviewStatus";
import { meetingKey } from "@/lib/notesReviewCall";
import { buildToDoGroups, countDueToday, countToDo } from "@/lib/todoList";
import { buildProductionUpdates } from "@/lib/productionUpdates";
import { groupScheduleChanges, isPastChange } from "@/lib/scheduleChanges";
import DashboardMain from "@/components/dashboard-main";

// Reads live data (today's date, whether a schedule exists) on every
// request — never statically cached from build time.
export const instant = false;

// One entry per review session pass that has at least one note, enriched
// with everything the to-do list, production updates, and Runner's panel
// need: review status, when its notes arrived, the matching schedule
// notes deadline (for "a day early" detection), and response/follow-up
// state.
function buildSessionsInfo(items) {
  const sessions = getAllSessionsSummary().filter((session) => session.milestone && session.note_count > 0);

  return sessions.map((session) => {
    const notes = getNotesForSession(session.id);
    const responses = getResponsesForSession(session.id);
    const earliestNoteAt = notes.reduce(
      (min, note) => (note.created_at < min ? note.created_at : min),
      notes[0].created_at
    );
    const matchingDeadline = items.find(
      (item) =>
        item.type === "notes" &&
        item.episode === `${session.show_code}_${session.episode_code}` &&
        item.department === session.department &&
        item.milestone === session.milestone
    );

    return {
      sessionId: session.id,
      episode: `${session.show_code}_${session.episode_code}`,
      department: session.department,
      milestone: session.milestone,
      noteCount: notes.length,
      responseCount: responses.length,
      status: computeReviewStatus(notes, responses, session.reviewed_at),
      notesInDateStr: earliestNoteAt.slice(0, 10),
      notesDeadline: matchingDeadline?.due_date ?? null,
      flowAddedAt: session.flow_added_at,
      followupsPreparedAt: session.followups_prepared_at,
    };
  });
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
  const items = importInfo ? getScheduleItemsForImport(importInfo.id) : [];
  const doneRows = getScheduleDoneMap();
  const unseenChanges = getUnseenScheduleChanges();
  const meetings = getMeetingsMap();

  const today = getToday();
  const todayDateStr = getTodayDateString();
  const previousWorkingDayStr = toDateString(previousWorkingDay(today));

  const meetingsByKey = new Map(
    meetings.map((meeting) => [
      meetingKey({ type: meeting.type, episode: meeting.episode, department: meeting.department, milestone: meeting.milestone }),
      meeting,
    ])
  );

  const sessionsInfo = buildSessionsInfo(items);
  const sessionInfoByKey = new Map(
    sessionsInfo.map((info) => [`${info.episode}|${info.department}|${info.milestone}`, info])
  );

  const todoGroups = buildToDoGroups({
    items,
    doneRows,
    todayStr: todayDateStr,
    sessionsInfo,
    meetingsByKey,
    dismissals: getTodoDismissals(),
  });
  const productionUpdates = buildProductionUpdates({
    items,
    doneRows,
    todayStr: todayDateStr,
    previousWorkingDayStr,
    meetingsByKey,
  });

  // Runner's panel: every open follow-up across every session (flat, with
  // its session's episode/department/milestone attached for the detail
  // line), plus a "ready to check" prompt for every reviewed session with
  // responses that's never had follow-ups prepared.
  const followups = [];
  const readyToCheck = [];
  for (const info of sessionsInfo) {
    if (info.followupsPreparedAt) {
      const sessionFollowups = getFollowupsForSession(info.sessionId);
      for (const followup of sessionFollowups) {
        followups.push({
          id: followup.id,
          sessionId: info.sessionId,
          episode: info.episode,
          department: info.department,
          milestone: info.milestone,
          owner: followup.owner,
          action: followup.action,
          shots: followup.shots,
          reason: followup.reason,
          doneAt: followup.done_at,
          dismissedAt: followup.dismissed_at,
        });
      }
    } else if (info.responseCount > 0) {
      readyToCheck.push({
        sessionId: info.sessionId,
        episode: info.episode,
        department: info.department,
        milestone: info.milestone,
      });
    }
  }
  const openFollowupsCount = followups.filter((f) => !f.doneAt && !f.dismissedAt).length;

  const todaysMeetings = meetings
    .filter((meeting) => meeting.start.slice(0, 10) === todayDateStr)
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((meeting) => ({
      ...meeting,
      reviewSessionId:
        sessionInfoByKey.get(`${meeting.episode}|${meeting.department}|${meeting.milestone}`)?.sessionId ?? null,
    }));

  const dueTodayDeadlines = items
    .filter((item) => item.due_date === todayDateStr)
    .map((item) => {
      const done = doneRows.some(
        (row) =>
          row.episode === item.episode &&
          row.department === item.department &&
          row.milestone === item.milestone &&
          row.type === item.type
      );
      return {
        key: `${item.episode}|${item.department}|${item.milestone}|${item.type}`,
        label: `${item.episode} ${item.department} ${item.milestone}${item.type === "notes" ? " notes" : ""}`,
        status: done ? (item.type === "notes" ? "received" : "delivered") : "waiting",
      };
    });

  const scheduleChangeCount = groupScheduleChanges(
    unseenChanges.filter((change) => !isPastChange(change, todayDateStr))
  ).length;

  return (
    <DashboardMain
      today={today}
      todayDateStr={todayDateStr}
      initialCounts={{
        overdue: todoGroups.overdue.length,
        dueToday: countDueToday(todoGroups),
        toDo: countToDo(todoGroups),
        scheduleChanges: scheduleChangeCount,
        fromRunner: openFollowupsCount + readyToCheck.length,
      }}
      initialTodoGroups={todoGroups}
      productionUpdates={productionUpdates}
      initialFollowups={followups}
      initialReadyToCheck={readyToCheck}
      todaysMeetings={todaysMeetings}
      dueTodayDeadlines={dueTodayDeadlines}
      initialScheduleChanges={unseenChanges}
      importDate={importInfo?.imported_at?.slice(0, 10) ?? null}
      scheduleItems={items}
      scheduleDoneRows={doneRows}
    />
  );
}
