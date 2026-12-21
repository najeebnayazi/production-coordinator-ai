import { connection } from "next/server";
import {
  isVercel,
  getLatestScheduleImport,
  getScheduleItemsForImport,
  getUnseenScheduleChanges,
  getScheduleDoneMap,
  getMeetingsMap,
  findReviewSession,
} from "@/lib/db";
import { getToday, getTodayDateString } from "@/lib/today";
import { buildUpdates, buildPrepItems } from "@/lib/dashboardSections";
import { parsePassNumber } from "@/lib/notesReviewCall";
import { SHOW_CODE } from "@/lib/constants";
import DashboardMain from "@/components/dashboard-main";

// Reads live data (today's date, whether a schedule exists) on every
// request — never statically cached from build time.
export const instant = false;

function formatToday(today) {
  const weekday = today.toLocaleDateString("en-GB", { weekday: "long" });
  const dayMonth = today.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return `${weekday}, ${dayMonth}`;
}

// Attaches the matching review session's id (so the dialog's agenda can
// link to it) to every notes item — null when the milestone has no
// numbered pass ("Blocking", "Final", ...) or no session exists yet.
function withReviewSessionId(item) {
  if (item.type !== "notes") return item;

  const passNumber = parsePassNumber(item.milestone);
  if (passNumber === null) return { ...item, reviewSessionId: null };

  const session = findReviewSession({
    showCode: SHOW_CODE,
    episodeCode: item.episode.split("_").pop(),
    department: item.department,
    passNumber,
  });

  return { ...item, reviewSessionId: session ? session.id : null };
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

  const today = getToday();
  const todayDateStr = getTodayDateString();

  const updates = buildUpdates(items, doneRows, today);
  const prepItems = buildPrepItems(items, today).map(withReviewSessionId);
  const todayItems = updates.todayItems.map(withReviewSessionId);

  return (
    <DashboardMain
      hasSchedule={hasSchedule}
      todayLabel={formatToday(today)}
      todayDateStr={todayDateStr}
      initialLastSevenOpen={updates.lastSevenOpen}
      initialLastSevenDone={updates.lastSevenDone}
      initialTodayItems={todayItems}
      nextSevenDays={updates.nextSevenDays}
      prepItems={prepItems}
      initialMeetings={getMeetingsMap()}
      unseenChanges={unseenChanges}
    />
  );
}
