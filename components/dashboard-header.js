import { formatFullDate } from "@/lib/scheduleChanges";

function Pill({ count, label, className }) {
  if (count === 0) return null;

  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${className}`}>
      {count} {label}
    </span>
  );
}

export default function DashboardHeader({ today, counts }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-sm font-medium text-text-faint">Today</p>
        <h1 className="text-2xl font-semibold text-text-primary">{formatFullDate(today)}</h1>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Pill
          count={counts.overdue}
          label={counts.overdue === 1 ? "overdue" : "overdue"}
          className="bg-status-late-bg text-status-late-text"
        />
        <Pill
          count={counts.dueToday}
          label="due today"
          className="bg-status-due-bg text-status-due-text"
        />
        <Pill
          count={counts.toDo}
          label="to do"
          className="border border-card-border bg-card-bg text-text-primary"
        />
        <Pill
          count={counts.scheduleChanges}
          label={counts.scheduleChanges === 1 ? "schedule change" : "schedule changes"}
          className="border border-card-border bg-card-bg text-text-primary"
        />
        <Pill
          count={counts.fromRunner}
          label="from Runner"
          className="border border-runner-border bg-runner-bg text-runner-text"
        />
      </div>
    </div>
  );
}
