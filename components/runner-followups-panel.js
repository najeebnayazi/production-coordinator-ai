"use client";

import { useEffect, useState } from "react";
import RunnerPanel, { RunnerCard } from "@/components/runner-panel";

function openFollowups(list) {
  return list.filter((f) => !f.doneAt && !f.dismissedAt);
}

function FollowupCard({ followup, pending, onDone, onNotNeeded }) {
  return (
    <RunnerCard>
      <p className="text-sm font-semibold text-text-primary">{followup.action}</p>
      <p className="text-xs text-text-faint">
        {followup.shots.join(", ")} &middot; from the {followup.department} {followup.milestone} review
      </p>
      <div className="mt-1 flex items-center gap-3">
        <button
          type="button"
          onClick={() => onDone(followup)}
          disabled={pending}
          className="text-xs font-medium text-runner-accent hover:underline disabled:opacity-50"
        >
          Done
        </button>
        <button
          type="button"
          onClick={() => onNotNeeded(followup)}
          disabled={pending}
          className="text-xs font-medium text-text-faint hover:text-text-primary disabled:opacity-50"
        >
          Not needed
        </button>
      </div>
    </RunnerCard>
  );
}

function ReadyToCheckCard({ session, pending, onCheck }) {
  return (
    <RunnerCard>
      <p className="text-sm font-semibold text-text-primary">
        {session.episode} {session.department} {session.milestone} was reviewed
      </p>
      <p className="text-xs text-text-faint">Responses are in. Runner hasn&apos;t looked for follow-ups yet.</p>
      <button
        type="button"
        onClick={() => onCheck(session)}
        disabled={pending}
        className="mt-1 flex h-7 w-fit shrink-0 items-center justify-center rounded-lg bg-runner-accent px-3 text-xs font-medium text-white disabled:opacity-50"
      >
        {pending ? "Checking…" : "Ask Runner to check for follow-ups"}
      </button>
    </RunnerCard>
  );
}

export default function RunnerFollowupsPanel({ initialFollowups, initialReadyToCheck, onCountChange }) {
  const [followups, setFollowups] = useState(initialFollowups);
  const [readyToCheck, setReadyToCheck] = useState(initialReadyToCheck);
  const [pendingFollowupIds, setPendingFollowupIds] = useState(() => new Set());
  const [checkingSessionIds, setCheckingSessionIds] = useState(() => new Set());

  const open = openFollowups(followups);

  useEffect(() => {
    if (!onCountChange) return;
    onCountChange(open.length + readyToCheck.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followups, readyToCheck]);

  async function setStatus(followup, body) {
    setPendingFollowupIds((prev) => new Set(prev).add(followup.id));
    try {
      const res = await fetch(`/api/sessions/${followup.sessionId}/followups/${followup.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const data = await res.json();
        setFollowups((prev) =>
          prev.map((f) =>
            f.id === followup.id ? { ...f, doneAt: data.doneAt, dismissedAt: data.dismissedAt } : f
          )
        );
      }
    } finally {
      setPendingFollowupIds((prev) => {
        const next = new Set(prev);
        next.delete(followup.id);
        return next;
      });
    }
  }

  async function handleCheck(session) {
    setCheckingSessionIds((prev) => new Set(prev).add(session.sessionId));
    try {
      const res = await fetch(`/api/sessions/${session.sessionId}/followups`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setReadyToCheck((prev) => prev.filter((s) => s.sessionId !== session.sessionId));
        setFollowups((prev) => [
          ...prev,
          ...data.followups.map((f) => ({
            id: f.id,
            sessionId: session.sessionId,
            episode: session.episode,
            department: session.department,
            milestone: session.milestone,
            owner: f.owner,
            action: f.action,
            shots: f.shots,
            reason: f.reason,
            doneAt: f.done_at,
            dismissedAt: f.dismissed_at,
          })),
        ]);
      }
    } finally {
      setCheckingSessionIds((prev) => {
        const next = new Set(prev);
        next.delete(session.sessionId);
        return next;
      });
    }
  }

  const isEmpty = open.length === 0 && readyToCheck.length === 0;

  return (
    <RunnerPanel subtitle="Your AI assistant · suggestions to check">
      <div>
        <p className="text-sm font-medium text-text-primary">Follow-ups from reviews</p>
      </div>

      {isEmpty ? (
        <p className="text-sm text-runner-text">Nothing to check right now.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {open.map((followup) => (
            <FollowupCard
              key={followup.id}
              followup={followup}
              pending={pendingFollowupIds.has(followup.id)}
              onDone={(f) => setStatus(f, { done: true })}
              onNotNeeded={(f) => setStatus(f, { dismissed: true })}
            />
          ))}
          {readyToCheck.map((session) => (
            <ReadyToCheckCard
              key={session.sessionId}
              session={session}
              pending={checkingSessionIds.has(session.sessionId)}
              onCheck={handleCheck}
            />
          ))}
        </div>
      )}
    </RunnerPanel>
  );
}
