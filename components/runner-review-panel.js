"use client";

import RunnerPanel, { RunnerCard } from "@/components/runner-panel";
import FlagTag from "@/components/flag-tag";
import { formatShortDate, formatPreparedWhen } from "@/lib/scheduleChanges";

function ProblemsList({ problems }) {
  if (problems.length === 0) return null;

  return (
    <div className="rounded-lg border border-runner-card-border bg-white p-2 text-xs">
      <p className="font-medium text-text-primary">
        {problems.length} issue{problems.length === 1 ? "" : "s"} with the AI&apos;s reply:
      </p>
      <ul className="list-inside list-disc text-text-secondary">
        {problems.map((problem, i) => (
          <li key={i}>{problem}</li>
        ))}
      </ul>
    </div>
  );
}

function NotesCheckCard({
  flags,
  flaggedShotCount,
  flagTypeCounts,
  notesChangedAt,
  flagsPreparedAt,
  preparing,
  prepareError,
  prepareProblems,
  onPrepare,
}) {
  const notesChangedSinceCheck = Boolean(notesChangedAt && flagsPreparedAt && notesChangedAt > flagsPreparedAt);

  return (
    <RunnerCard>
      <p className="text-sm font-semibold text-text-primary">Notes check</p>
      <p className="text-sm text-text-secondary">
        {flags.length} flag{flags.length === 1 ? "" : "s"} on {flaggedShotCount} shot
        {flaggedShotCount === 1 ? "" : "s"}
      </p>

      {flagTypeCounts.size > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {[...flagTypeCounts.entries()].map(([flagType, count]) => (
            <div key={flagType} className="flex items-center gap-1">
              <FlagTag flagType={flagType} confidence="high" />
              <span className="text-xs text-text-secondary">{count}</span>
            </div>
          ))}
          <div className="flex items-center gap-1">
            <span className="inline-block h-3.5 w-7 rounded-full" style={{ border: "1px dashed #6B6760" }} />
            <span className="text-[11px] text-text-faint">Dashed = check</span>
          </div>
        </div>
      )}

      {notesChangedSinceCheck && (
        <p className="text-xs font-medium text-status-due-text">
          Notes changed after Runner&apos;s check on {formatShortDate(notesChangedAt.slice(0, 10))}.
        </p>
      )}

      {prepareError && <p className="text-xs text-red-600">{prepareError}</p>}
      <ProblemsList problems={prepareProblems} />

      <button
        type="button"
        onClick={onPrepare}
        disabled={preparing}
        className="mt-1 flex h-7 w-fit shrink-0 items-center justify-center rounded-lg bg-runner-accent px-3 text-xs font-medium text-white disabled:opacity-50"
      >
        {preparing ? "Checking…" : flagsPreparedAt ? "Ask Runner to check again" : "Ask Runner to check the notes"}
      </button>
    </RunnerCard>
  );
}

function FollowupRow({ followup, pending, onDone, onNotNeeded, onUndo }) {
  return (
    <div className="flex items-start justify-between gap-2 border-t border-runner-card-border pt-2 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm text-text-primary">
          <span className="font-medium">{followup.owner}</span> &middot; {followup.action} &middot;{" "}
          {followup.shots.join(", ")}
        </p>
        <p className="text-xs text-text-faint">from your response &ldquo;{followup.reason}&rdquo;</p>
      </div>

      {followup.done_at ? (
        <span className="flex shrink-0 items-center gap-1.5 text-xs">
          <span className="font-medium text-status-done-text">Done</span>
          <button
            type="button"
            onClick={() => onUndo(followup)}
            disabled={pending}
            className="font-medium text-text-primary hover:underline disabled:opacity-50"
          >
            Undo
          </button>
        </span>
      ) : followup.dismissed_at ? (
        <span className="flex shrink-0 items-center gap-1.5 text-xs">
          <span className="font-medium text-text-faint">Not needed</span>
          <button
            type="button"
            onClick={() => onUndo(followup)}
            disabled={pending}
            className="font-medium text-text-primary hover:underline disabled:opacity-50"
          >
            Undo
          </button>
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => onDone(followup)}
            disabled={pending}
            className="font-medium text-runner-accent hover:underline disabled:opacity-50"
          >
            Done
          </button>
          <button
            type="button"
            onClick={() => onNotNeeded(followup)}
            disabled={pending}
            className="font-medium text-text-faint hover:text-text-primary disabled:opacity-50"
          >
            Not needed
          </button>
        </span>
      )}
    </div>
  );
}

function FollowupsCard({
  responses,
  followups,
  followupsPreparedAt,
  responsesChangedAt,
  preparingFollowups,
  followupsError,
  followupsProblems,
  togglingFollowupIds,
  onPrepare,
  onDone,
  onNotNeeded,
  onUndo,
}) {
  const responsesChangedSinceCheck = Boolean(
    responsesChangedAt && followupsPreparedAt && responsesChangedAt > followupsPreparedAt
  );

  return (
    <RunnerCard>
      <p className="text-sm font-semibold text-text-primary">Follow-ups</p>

      {responses.length === 0 ? (
        <p className="text-sm text-text-secondary">Follow-ups appear after the review, once responses are in.</p>
      ) : (
        <>
          {followupsError && <p className="text-xs text-red-600">{followupsError}</p>}
          <ProblemsList problems={followupsProblems} />

          {followupsPreparedAt ? (
            <>
              {followups.length === 0 ? (
                <p className="text-sm text-text-secondary">No follow-ups.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {followups.map((followup) => (
                    <FollowupRow
                      key={followup.id}
                      followup={followup}
                      pending={togglingFollowupIds.has(followup.id)}
                      onDone={onDone}
                      onNotNeeded={onNotNeeded}
                      onUndo={onUndo}
                    />
                  ))}
                </div>
              )}

              {responsesChangedSinceCheck && (
                <p className="text-xs font-medium text-status-due-text">
                  Responses changed since Runner&apos;s check on {formatShortDate(responsesChangedAt.slice(0, 10))}.
                </p>
              )}

              <p className="text-xs text-text-faint">
                Checked {formatPreparedWhen(followupsPreparedAt)} &middot;{" "}
                <button
                  type="button"
                  onClick={onPrepare}
                  disabled={preparingFollowups}
                  className="font-medium text-runner-accent hover:underline disabled:opacity-50"
                >
                  {preparingFollowups ? "Checking…" : "Check again"}
                </button>
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={onPrepare}
              disabled={preparingFollowups}
              className="mt-1 flex h-7 w-fit shrink-0 items-center justify-center rounded-lg bg-runner-accent px-3 text-xs font-medium text-white disabled:opacity-50"
            >
              {preparingFollowups ? "Checking…" : "Ask Runner to check for follow-ups"}
            </button>
          )}
        </>
      )}
    </RunnerCard>
  );
}

export default function RunnerReviewPanel(props) {
  return (
    <RunnerPanel subtitle="Your AI assistant">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <NotesCheckCard
          flags={props.flags}
          flaggedShotCount={props.flaggedShotCount}
          flagTypeCounts={props.flagTypeCounts}
          notesChangedAt={props.notesChangedAt}
          flagsPreparedAt={props.flagsPreparedAt}
          preparing={props.preparing}
          prepareError={props.prepareError}
          prepareProblems={props.prepareProblems}
          onPrepare={props.onPrepareFlags}
        />
        <FollowupsCard
          responses={props.responses}
          followups={props.followups}
          followupsPreparedAt={props.followupsPreparedAt}
          responsesChangedAt={props.responsesChangedAt}
          preparingFollowups={props.preparingFollowups}
          followupsError={props.followupsError}
          followupsProblems={props.followupsProblems}
          togglingFollowupIds={props.togglingFollowupIds}
          onPrepare={props.onPrepareFollowups}
          onDone={props.onFollowupDone}
          onNotNeeded={props.onFollowupNotNeeded}
          onUndo={props.onFollowupUndo}
        />
      </div>
    </RunnerPanel>
  );
}
