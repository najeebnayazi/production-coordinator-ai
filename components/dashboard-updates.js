"use client";

import { useMemo, useState } from "react";
import { formatUpdatesText } from "@/lib/dashboardSections";
import { formatShortDate } from "@/lib/scheduleChanges";
import { meetingKey, formatMeetingWhen } from "@/lib/notesReviewCall";

function keyOf(item) {
  return `${item.episode}|${item.department}|${item.milestone}|${item.type}`;
}

function itemLabel(item) {
  const base = `${item.episode} ${item.department} ${item.milestone}`;
  return item.type === "notes" ? `${base} notes` : base;
}

function doneVerb(item) {
  return item.type === "notes" ? "in" : "delivered";
}

// When a matching review session has notes, this replaces the plain
// "delivered"/"notes in" wording with the note count and review status —
// the schedule item and the session's state read as one line, never two.
// Done items are grouped by when they happened, not their due date, so
// the due date is no longer implied by the group — it's spelled out.
function doneDisplayText(item) {
  const base = item.reviewSession
    ? `${itemLabel(item)} ${reviewStatusText(item.reviewSession)}`
    : `${itemLabel(item)} ${doneVerb(item)}`;
  return `${base}, due ${formatShortDate(item.due_date)}`;
}

function reviewStatusText({ noteCount, status }) {
  const statusText = status === "reviewed" ? "reviewed" : "review pending";
  return `in · ${noteCount} note${noteCount === 1 ? "" : "s"} · ${statusText}`;
}

function doneButtonLabel(item) {
  return item.type === "notes" ? "Notes in" : "Delivered";
}

function OpenRow({ item, onMarkDone, pending }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5">
      <p className="text-sm text-text-secondary">
        {itemLabel(item)} <span className="font-medium text-red-600">late</span> (due{" "}
        {formatShortDate(item.due_date)})
      </p>
      <button
        type="button"
        onClick={() => onMarkDone(item)}
        disabled={pending}
        className="flex h-7 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-white disabled:opacity-50"
      >
        {doneButtonLabel(item)}
      </button>
    </div>
  );
}

function TodayRow({ item, onMarkDone, pending, meeting, onSetUpCall }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-1.5">
      <p className="text-sm text-text-secondary">{itemLabel(item)}</p>
      <div className="flex shrink-0 items-center gap-2">
        {item.type === "notes" &&
          (meeting ? (
            <span className="flex items-center gap-2 text-xs">
              <span className="text-text-secondary">
                Call set up · {formatMeetingWhen(meeting.start)}
              </span>
              <button
                type="button"
                onClick={() => onSetUpCall(item)}
                className="font-medium text-primary hover:underline"
              >
                Edit
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onSetUpCall(item)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Set up call
            </button>
          ))}
        <button
          type="button"
          onClick={() => onMarkDone(item)}
          disabled={pending}
          className="flex h-7 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-white disabled:opacity-50"
        >
          {doneButtonLabel(item)}
        </button>
      </div>
    </div>
  );
}

function DoneRow({ item }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1">
      <span
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#1F5E2A] text-[9px] leading-none text-white"
        aria-hidden="true"
      >
        &#10003;
      </span>
      <p className="text-sm text-text-secondary">{doneDisplayText(item)}</p>
    </div>
  );
}

export default function DashboardUpdates({
  initialLastSevenOpen,
  initialLastSevenDone,
  initialTodayItems,
  initialTodayDone,
  nextSevenDays,
  meetingsByKey,
  onSetUpCall,
}) {
  const [lastSevenOpen, setLastSevenOpen] = useState(initialLastSevenOpen);
  const [lastSevenDone] = useState(initialLastSevenDone);
  const [todayItems, setTodayItems] = useState(initialTodayItems);
  const [todayDone, setTodayDone] = useState(initialTodayDone);
  const [showDone, setShowDone] = useState(false);
  const [pendingKeys, setPendingKeys] = useState(() => new Set());
  const [copied, setCopied] = useState(false);

  async function handleMarkDone(item, group) {
    const key = keyOf(item);
    setPendingKeys((prev) => new Set(prev).add(key));

    try {
      const res = await fetch("/api/schedule/done", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          episode: item.episode,
          department: item.department,
          milestone: item.milestone,
          type: item.type,
          done: true,
        }),
      });
      if (res.ok) {
        // Marking done happens now — in real (non-demo-date) use that's
        // always today, so the optimistic update goes straight to
        // todayDone; a demo-date mismatch self-corrects on next load.
        if (group === "lastSeven") {
          setLastSevenOpen((prev) => prev.filter((i) => keyOf(i) !== key));
          setTodayDone((prev) => [...prev, item]);
        } else {
          setTodayItems((prev) => prev.filter((i) => keyOf(i) !== key));
          setTodayDone((prev) => [...prev, item]);
        }
      }
    } finally {
      setPendingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  const data = useMemo(
    () => ({ lastSevenOpen, lastSevenDone, todayItems, todayDone, nextSevenDays }),
    [lastSevenOpen, lastSevenDone, todayItems, todayDone, nextSevenDays]
  );

  const hasAny =
    lastSevenOpen.length > 0 ||
    lastSevenDone.length > 0 ||
    todayItems.length > 0 ||
    todayDone.length > 0 ||
    nextSevenDays.length > 0;

  async function handleCopy() {
    const text = formatUpdatesText(data);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable (permissions, insecure context) — nothing
      // destructive happened, just no feedback to show.
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-card-border bg-card-bg p-5">
      <div className="flex items-center justify-between">
        <p className="font-semibold text-text-primary">Updates</p>
        {hasAny && (
          <button
            type="button"
            onClick={handleCopy}
            className="text-xs font-medium text-primary hover:underline"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        )}
      </div>

      {!hasAny ? (
        <p className="text-sm text-text-secondary">No updates for today yet.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold uppercase text-text-faint">Last 7 days</p>
            {lastSevenOpen.length === 0 && lastSevenDone.length === 0 ? (
              <p className="text-sm text-text-secondary">Nothing in the last 7 days.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {lastSevenOpen.map((item) => (
                  <OpenRow
                    key={keyOf(item)}
                    item={item}
                    onMarkDone={(it) => handleMarkDone(it, "lastSeven")}
                    pending={pendingKeys.has(keyOf(item))}
                  />
                ))}
                {lastSevenDone.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => setShowDone((v) => !v)}
                      className="self-start text-xs font-medium text-primary hover:underline"
                    >
                      {lastSevenDone.length} done
                    </button>
                    {showDone &&
                      lastSevenDone.map((item) => <DoneRow key={keyOf(item)} item={item} />)}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold uppercase text-text-faint">Today</p>
            {todayItems.length === 0 && todayDone.length === 0 ? (
              <p className="text-sm text-text-secondary">Nothing due today.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {todayItems.map((item) => (
                  <TodayRow
                    key={keyOf(item)}
                    item={item}
                    onMarkDone={(it) => handleMarkDone(it, "today")}
                    pending={pendingKeys.has(keyOf(item))}
                    meeting={meetingsByKey.get(meetingKey({ ...item, type: "notes_review" }))}
                    onSetUpCall={onSetUpCall}
                  />
                ))}
                {todayDone.map((item) => (
                  <DoneRow key={keyOf(item)} item={item} />
                ))}
              </div>
            )}
          </div>

          {nextSevenDays.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold uppercase text-text-faint">Next 7 days</p>
              <ul className="flex flex-col gap-0.5">
                {nextSevenDays.map((day) => (
                  <li key={day.dateStr} className="text-sm text-text-secondary">
                    <span className="font-medium text-text-primary">{day.label}:</span>{" "}
                    {day.items.map((item, i) => (
                      <span key={keyOf(item)}>
                        {i > 0 && ", "}
                        {itemLabel(item)}
                        {item.atRisk && (
                          <span className="ml-1 inline-flex items-center rounded-full bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-600">
                            at risk
                          </span>
                        )}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
