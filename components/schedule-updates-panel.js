"use client";

import { useEffect, useState } from "react";
import { groupScheduleChanges, sortByNearestDate, isPastChange, formatShortDate } from "@/lib/scheduleChanges";

function daysBetween(aStr, bStr) {
  const a = new Date(`${aStr}T00:00:00`);
  const b = new Date(`${bStr}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

function changeLines(change) {
  if (change.changeType === "moved") {
    const days = Math.abs(daysBetween(change.oldDate, change.newDate));
    const direction = change.newDate > change.oldDate ? "later" : "earlier";
    return {
      headline: `Moved from ${formatShortDate(change.oldDate)} to ${formatShortDate(change.newDate)}`,
      detail: `${days} day${days === 1 ? "" : "s"} ${direction}${change.groupedWithNotes ? " · notes move with it" : ""}`,
    };
  }
  if (change.changeType === "added") {
    return { headline: `Added · due ${formatShortDate(change.newDate)}`, detail: null };
  }
  return { headline: `Removed · was due ${formatShortDate(change.oldDate)}`, detail: null };
}

function ChangeRow({ change, pending, onGotIt }) {
  const { headline, detail } = changeLines(change);

  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <div>
        <p className="text-sm text-text-secondary">
          <span className="font-semibold text-text-primary">
            {change.episode} {change.department} {change.milestone}
          </span>
          {" — "}
          {headline}
        </p>
        {detail && <p className="text-xs text-status-due-text">{detail}</p>}
      </div>
      <button
        type="button"
        onClick={() => onGotIt(change)}
        disabled={pending}
        className="shrink-0 text-xs font-medium text-primary hover:underline disabled:opacity-50"
      >
        Got it
      </button>
    </div>
  );
}

export default function ScheduleUpdatesPanel({ initialChanges, today, importDate, onCountChange }) {
  const [changes, setChanges] = useState(initialChanges);
  const [pendingIds, setPendingIds] = useState(() => new Set());

  const groupedChanges = sortByNearestDate(
    groupScheduleChanges(changes.filter((change) => !isPastChange(change, today)))
  );

  useEffect(() => {
    onCountChange?.(groupedChanges.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changes]);

  async function handleGotIt(change) {
    setPendingIds((prev) => new Set([...prev, ...change.changeIds]));
    try {
      const res = await fetch("/api/schedule/changes/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: change.changeIds }),
      });
      if (res.ok) {
        setChanges((prev) => prev.filter((c) => !change.changeIds.includes(c.id)));
      }
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        change.changeIds.forEach((id) => next.delete(id));
        return next;
      });
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-[14px] border border-card-border bg-card-bg p-5">
      <div>
        <p className="font-semibold text-text-primary">What changed in the schedule</p>
        {importDate && <p className="text-sm text-text-faint">From the update on {formatShortDate(importDate)}</p>}
      </div>

      {groupedChanges.length === 0 ? (
        <p className="text-sm text-text-secondary">No schedule changes yet.</p>
      ) : (
        <div className="flex flex-col divide-y divide-card-border">
          {groupedChanges.map((change) => (
            <ChangeRow
              key={change.changeIds.join("-")}
              change={change}
              pending={change.changeIds.some((id) => pendingIds.has(id))}
              onGotIt={handleGotIt}
            />
          ))}
        </div>
      )}
    </div>
  );
}
