import { formatShortDate, moveDirection, changeIsThisWeek } from "@/lib/scheduleChanges";

function changeLabel(change) {
  return `${change.episode} · ${change.department} · ${change.milestone}`;
}

function changeDetail(change) {
  if (change.changeType === "moved") {
    const suffix = change.groupedWithNotes ? " (notes due moves with it)" : "";
    return `${formatShortDate(change.oldDate)} → ${formatShortDate(change.newDate)} · ${moveDirection(change)}${suffix}`;
  }
  if (change.changeType === "added") {
    const suffix = change.groupedWithNotes ? " (notes due added too)" : "";
    return `${formatShortDate(change.newDate)} · added${suffix}`;
  }
  const suffix = change.groupedWithNotes ? " (notes due removed too)" : "";
  return `${formatShortDate(change.oldDate)} · removed${suffix}`;
}

export default function ScheduleChangeLine({ change, today, action }) {
  const thisWeek = changeIsThisWeek(change, today);

  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <p className="text-sm text-text-secondary">
        <span className="font-medium text-text-primary">{changeLabel(change)}:</span>{" "}
        {changeDetail(change)}
        {thisWeek && (
          <span className="ml-2 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
            This week
          </span>
        )}
      </p>
      {action}
    </div>
  );
}
