"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatShortDate } from "@/lib/scheduleChanges";
import { meetingKey, formatMeetingWhen } from "@/lib/notesReviewCall";
import DashboardScheduleChanges from "@/components/dashboard-schedule-changes";
import DashboardUpdates from "@/components/dashboard-updates";
import NotesReviewCallDialog from "@/components/notes-review-call-dialog";

function prepItemKey(item) {
  return meetingKey({ ...item, type: "notes_review" });
}

function PrepRow({ item, meeting, onSetUpCall, onMarkReviewed, markingReviewed }) {
  return (
    <li className="flex items-center justify-between gap-3 text-sm text-text-secondary">
      <span>
        {item.overdue ? (
          <>
            {item.episode} {item.department} {item.milestone}{" "}
            <span className="font-medium text-amber-600">
              Review overdue · notes in since {formatShortDate(item.reviewSession.notesInDate)}
            </span>
          </>
        ) : item.due_date ? (
          <>
            {item.episode} {item.department} {item.milestone} notes due{" "}
            {formatShortDate(item.due_date)}
          </>
        ) : (
          <>
            {item.episode} {item.department} {item.milestone} notes in, review pending
          </>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-2 text-xs">
        {item.reviewSession?.status === "pending" && (
          <button
            type="button"
            onClick={() => onMarkReviewed(item)}
            disabled={markingReviewed}
            className="font-medium text-primary hover:underline disabled:opacity-50"
          >
            Mark reviewed
          </button>
        )}
        {meeting ? (
          <span className="flex items-center gap-2">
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
            className="font-medium text-primary hover:underline"
          >
            Set up call
          </button>
        )}
      </span>
    </li>
  );
}

function isFollowUpGroupEmpty(group) {
  return group.flowDone && group.followupsPrepared && group.followups.length === 0;
}

function FollowUpGroup({ group, onMarkFlowDone, onMarkFollowupDone, pendingKeys }) {
  const flowKey = `flow:${group.sessionId}`;

  return (
    <li className="flex flex-col gap-1.5 border-t border-card-border pt-3 text-sm first:border-t-0 first:pt-0">
      <p className="text-xs font-semibold uppercase text-text-faint">
        {group.episode} {group.department} {group.milestone}
      </p>

      {!group.flowDone && (
        <div className="flex items-center justify-between gap-3 text-text-secondary">
          <span>
            Add {group.episode} {group.department} {group.milestone} notes to Flow
          </span>
          <button
            type="button"
            onClick={() => onMarkFlowDone(group)}
            disabled={pendingKeys.has(flowKey)}
            className="shrink-0 text-xs font-medium text-primary hover:underline disabled:opacity-50"
          >
            Done
          </button>
        </div>
      )}

      {!group.followupsPrepared ? (
        <Link
          href={`/sessions/${group.sessionId}`}
          className="text-xs font-medium text-primary hover:underline"
        >
          Prepare follow-ups
        </Link>
      ) : (
        group.followups.map((followup) => {
          const key = `followup:${followup.id}`;
          return (
            <div
              key={followup.id}
              className="flex items-center justify-between gap-3 text-text-secondary"
            >
              <span>
                {followup.owner} &middot; {followup.action} &middot; {followup.shots.join(", ")}
              </span>
              <button
                type="button"
                onClick={() => onMarkFollowupDone(group, followup)}
                disabled={pendingKeys.has(key)}
                className="shrink-0 text-xs font-medium text-primary hover:underline disabled:opacity-50"
              >
                Done
              </button>
            </div>
          );
        })
      )}
    </li>
  );
}

export default function DashboardMain({
  hasSchedule,
  todayLabel,
  todayDateStr,
  initialLastSevenOpen,
  initialLastSevenDone,
  initialTodayItems,
  initialTodayDone,
  nextSevenDays,
  prepItems: initialPrepItems,
  initialFollowUpGroups,
  initialMeetings,
  unseenChanges,
}) {
  const [meetings, setMeetings] = useState(initialMeetings);
  const [activeItem, setActiveItem] = useState(null);
  const [prepItems, setPrepItems] = useState(initialPrepItems);
  const [markingReviewedKeys, setMarkingReviewedKeys] = useState(() => new Set());
  const [followUpGroups, setFollowUpGroups] = useState(initialFollowUpGroups);
  const [followUpPendingKeys, setFollowUpPendingKeys] = useState(() => new Set());

  const meetingsByKey = useMemo(() => {
    const map = new Map();
    for (const meeting of meetings) map.set(meetingKey(meeting), meeting);
    return map;
  }, [meetings]);

  const todaysMeetings = useMemo(
    () =>
      meetings
        .filter((meeting) => meeting.start.slice(0, 10) === todayDateStr)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [meetings, todayDateStr]
  );

  function openCallDialog(item) {
    setActiveItem(item);
  }

  async function handleMarkReviewed(item) {
    const key = prepItemKey(item);
    setMarkingReviewedKeys((prev) => new Set(prev).add(key));

    try {
      const res = await fetch(`/api/sessions/${item.reviewSessionId}/reviewed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewed: true }),
      });
      if (res.ok) {
        setPrepItems((prev) => prev.filter((i) => prepItemKey(i) !== key));
      }
    } finally {
      setMarkingReviewedKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  const activeMeeting = activeItem
    ? meetingsByKey.get(meetingKey({ ...activeItem, type: "notes_review" }))
    : undefined;

  async function handleMarkFlowDone(group) {
    const key = `flow:${group.sessionId}`;
    setFollowUpPendingKeys((prev) => new Set(prev).add(key));

    try {
      const res = await fetch(`/api/sessions/${group.sessionId}/flow-added`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ added: true }),
      });
      if (res.ok) {
        setFollowUpGroups((prev) =>
          prev
            .map((g) => (g.sessionId === group.sessionId ? { ...g, flowDone: true } : g))
            .filter((g) => !isFollowUpGroupEmpty(g))
        );
      }
    } finally {
      setFollowUpPendingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  async function handleMarkFollowupDone(group, followup) {
    const key = `followup:${followup.id}`;
    setFollowUpPendingKeys((prev) => new Set(prev).add(key));

    try {
      const res = await fetch(`/api/sessions/${group.sessionId}/followups/${followup.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: true }),
      });
      if (res.ok) {
        setFollowUpGroups((prev) =>
          prev
            .map((g) =>
              g.sessionId === group.sessionId
                ? { ...g, followups: g.followups.filter((f) => f.id !== followup.id) }
                : g
            )
            .filter((g) => !isFollowUpGroupEmpty(g))
        );
      }
    } finally {
      setFollowUpPendingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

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

      <h1 className="text-2xl font-semibold text-text-primary">{todayLabel}</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <DashboardUpdates
            initialLastSevenOpen={initialLastSevenOpen}
            initialLastSevenDone={initialLastSevenDone}
            initialTodayItems={initialTodayItems}
            initialTodayDone={initialTodayDone}
            nextSevenDays={nextSevenDays}
            meetingsByKey={meetingsByKey}
            onSetUpCall={openCallDialog}
          />

          <div className="flex flex-col gap-2 rounded-xl border border-card-border bg-card-bg p-5">
            <p className="font-semibold text-text-primary">Prep</p>
            {prepItems.length === 0 ? (
              <p className="text-sm text-text-secondary">Nothing to prep yet.</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {prepItems.map((item) => (
                  <PrepRow
                    key={prepItemKey(item)}
                    item={item}
                    meeting={meetingsByKey.get(prepItemKey(item))}
                    onSetUpCall={openCallDialog}
                    onMarkReviewed={handleMarkReviewed}
                    markingReviewed={markingReviewedKeys.has(prepItemKey(item))}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-card-border bg-card-bg p-5">
            <p className="font-semibold text-text-primary">Follow-ups</p>
            {followUpGroups.length === 0 ? (
              <p className="text-sm text-text-secondary">No follow-ups from recent reviews.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {followUpGroups.map((group) => (
                  <FollowUpGroup
                    key={group.sessionId}
                    group={group}
                    onMarkFlowDone={handleMarkFlowDone}
                    onMarkFollowupDone={handleMarkFollowupDone}
                    pendingKeys={followUpPendingKeys}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2 rounded-xl border border-card-border bg-card-bg p-5">
            <p className="font-semibold text-text-primary">Today&apos;s meetings</p>
            {todaysMeetings.length === 0 ? (
              <p className="text-sm text-text-secondary">No meetings scheduled today.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {todaysMeetings.map((meeting) => (
                  <li key={meetingKey(meeting)} className="text-sm text-text-secondary">
                    {meeting.start.slice(11, 16)} &middot; {meeting.title} &middot;{" "}
                    {meeting.attendees.length} attendee
                    {meeting.attendees.length === 1 ? "" : "s"}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <DashboardScheduleChanges initialChanges={unseenChanges} today={todayDateStr} />
        </div>
      </div>

      {activeItem && (
        <NotesReviewCallDialog
          key={prepItemKey(activeItem)}
          item={activeItem}
          existingMeeting={activeMeeting}
          onRequestClose={() => setActiveItem(null)}
          onSaved={setMeetings}
        />
      )}
    </div>
  );
}
