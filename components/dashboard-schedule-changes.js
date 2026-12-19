"use client";

import { useMemo, useState } from "react";
import { groupScheduleChanges, sortByNearestDate, isPastChange } from "@/lib/scheduleChanges";
import ScheduleChangeLine from "@/components/schedule-change-line";

export default function DashboardScheduleChanges({ initialChanges, today }) {
  const [changes, setChanges] = useState(initialChanges);
  const [pendingIds, setPendingIds] = useState(() => new Set());

  const groupedChanges = useMemo(
    () =>
      sortByNearestDate(
        groupScheduleChanges(changes.filter((change) => !isPastChange(change, today)))
      ),
    [changes, today]
  );

  async function markSeen(ids) {
    setPendingIds((prev) => new Set([...prev, ...ids]));

    try {
      const res = await fetch("/api/schedule/changes/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setChanges((prev) => prev.filter((change) => !ids.includes(change.id)));
    } catch {
      setPendingIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    }
  }

  async function markAllSeen() {
    const allIds = changes.map((change) => change.id);
    setPendingIds(new Set(allIds));

    try {
      const res = await fetch("/api/schedule/changes/seen-all", { method: "POST" });
      if (!res.ok) throw new Error();
      setChanges([]);
    } catch {
      setPendingIds(new Set());
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-card-border bg-card-bg p-5">
      <div className="flex items-center justify-between">
        <p className="font-semibold text-text-primary">Schedule changes</p>
        {groupedChanges.length > 0 && (
          <button
            type="button"
            onClick={markAllSeen}
            className="text-xs font-medium text-primary hover:underline"
          >
            Mark all seen
          </button>
        )}
      </div>

      {groupedChanges.length === 0 ? (
        <p className="text-sm text-text-secondary">No schedule changes yet.</p>
      ) : (
        <div className="flex flex-col divide-y divide-card-border">
          {groupedChanges.map((change) => (
            <ScheduleChangeLine
              key={change.changeIds.join("-")}
              change={change}
              today={today}
              action={
                <button
                  type="button"
                  onClick={() => markSeen(change.changeIds)}
                  disabled={change.changeIds.some((id) => pendingIds.has(id))}
                  className="shrink-0 text-xs font-medium text-primary hover:underline disabled:opacity-50"
                >
                  Mark seen
                </button>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
