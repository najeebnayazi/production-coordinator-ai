"use client";

import { useState } from "react";
import DashboardHeader from "@/components/dashboard-header";
import ToDoList from "@/components/todo-list";
import ProductionUpdatesPanel from "@/components/production-updates-panel";
import RunnerFollowupsPanel from "@/components/runner-followups-panel";
import TodaysCalendar from "@/components/todays-calendar";
import ScheduleUpdatesPanel from "@/components/schedule-updates-panel";
import EpisodesAtAGlance from "@/components/episodes-at-a-glance";

export default function DashboardMain({
  today,
  todayDateStr,
  initialCounts,
  initialTodoGroups,
  productionUpdates,
  initialFollowups,
  initialReadyToCheck,
  todaysMeetings,
  dueTodayDeadlines,
  initialScheduleChanges,
  importDate,
  scheduleItems,
  scheduleDoneRows,
}) {
  const [counts, setCounts] = useState(initialCounts);

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 p-8">
      <DashboardHeader today={today} counts={counts} />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-5">
          <ToDoList
            initialGroups={initialTodoGroups}
            onCountsChange={({ overdue, dueToday, toDo }) =>
              setCounts((prev) => ({ ...prev, overdue, dueToday, toDo }))
            }
          />
          <ProductionUpdatesPanel data={productionUpdates} />
        </div>

        <div className="flex flex-col gap-5">
          <RunnerFollowupsPanel
            initialFollowups={initialFollowups}
            initialReadyToCheck={initialReadyToCheck}
            onCountChange={(fromRunner) => setCounts((prev) => ({ ...prev, fromRunner }))}
          />
          <TodaysCalendar meetings={todaysMeetings} dueTodayDeadlines={dueTodayDeadlines} />
          <ScheduleUpdatesPanel
            initialChanges={initialScheduleChanges}
            today={todayDateStr}
            importDate={importDate}
            onCountChange={(scheduleChanges) => setCounts((prev) => ({ ...prev, scheduleChanges }))}
          />
        </div>
      </div>

      <EpisodesAtAGlance items={scheduleItems} doneRows={scheduleDoneRows} today={todayDateStr} />
    </div>
  );
}
