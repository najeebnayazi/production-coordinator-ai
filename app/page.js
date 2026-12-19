import Link from "next/link";
import { connection } from "next/server";
import {
  isVercel,
  getLatestScheduleImport,
  getScheduleItemsForImport,
  getUnseenScheduleChanges,
  getScheduleDoneMap,
} from "@/lib/db";
import { getToday, getTodayDateString } from "@/lib/today";
import { formatShortDate } from "@/lib/scheduleChanges";
import { buildUpdates, buildPrepItems } from "@/lib/dashboardSections";
import DashboardScheduleChanges from "@/components/dashboard-schedule-changes";
import DashboardUpdates from "@/components/dashboard-updates";

// Reads live data (today's date, whether a schedule exists) on every
// request — never statically cached from build time.
export const instant = false;

function formatToday(today) {
  const weekday = today.toLocaleDateString("en-GB", { weekday: "long" });
  const dayMonth = today.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return `${weekday}, ${dayMonth}`;
}

function DashboardCard({ title, emptyText }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-card-border bg-card-bg p-5">
      <p className="font-semibold text-text-primary">{title}</p>
      <p className="text-sm text-text-secondary">{emptyText}</p>
    </div>
  );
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
  const prepItems = buildPrepItems(items, today);

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-6 p-8">
      {!hasSchedule && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-card-border bg-card-bg p-4">
          <p className="text-sm text-text-primary">
            Upload the master schedule to fill your dashboard.
          </p>
          <Link href="/schedule" className="text-sm font-medium text-primary hover:underline">
            Master Schedule
          </Link>
        </div>
      )}

      <h1 className="text-2xl font-semibold text-text-primary">{formatToday(today)}</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <DashboardUpdates
            initialLastSevenOpen={updates.lastSevenOpen}
            initialLastSevenDone={updates.lastSevenDone}
            initialTodayItems={updates.todayItems}
            nextSevenDays={updates.nextSevenDays}
          />
          <div className="flex flex-col gap-2 rounded-xl border border-card-border bg-card-bg p-5">
            <p className="font-semibold text-text-primary">Prep</p>
            {prepItems.length === 0 ? (
              <p className="text-sm text-text-secondary">Nothing to prep yet.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {prepItems.map((item) => (
                  <li
                    key={`${item.episode}|${item.department}|${item.milestone}|${item.type}`}
                    className="text-sm text-text-secondary"
                  >
                    {item.episode} {item.department} {item.milestone} notes due{" "}
                    {formatShortDate(item.due_date)}, set up the notes review call
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <DashboardCard title="Today's meetings" emptyText="No meetings scheduled today." />
          <DashboardScheduleChanges initialChanges={unseenChanges} today={todayDateStr} />
        </div>
      </div>
    </div>
  );
}
