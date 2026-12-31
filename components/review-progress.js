"use client";

import { formatShortDateTime, formatTimeOnly } from "@/lib/scheduleChanges";

// Plain code (never Runner's colours) — a reviewed session pass's three
// steps always happen in this order, so "done" and "the next step" are
// enough to describe every state: no step is ever done out of sequence.
function Step({ done, label, detail }) {
  return (
    <div className="flex items-start gap-2">
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
          done ? "bg-status-done-text text-white" : "border-2 border-card-border"
        }`}
        aria-hidden="true"
      >
        {done ? "✓" : ""}
      </span>
      <div>
        <p className="text-sm font-medium text-text-primary">{label}</p>
        {detail && <p className="text-xs text-text-faint">{detail}</p>}
      </div>
    </div>
  );
}

export default function ReviewProgress({
  notes,
  responses,
  reviewedAt,
  flowAddedAt,
  meeting,
  onMarkReviewed,
  onUndoReviewed,
  markingReviewed,
  onMarkFlowAdded,
  onUndoFlowAdded,
  markingFlowAdded,
}) {
  if (notes.length === 0) return null;

  const earliestNoteAt = notes.reduce(
    (min, note) => (note.created_at < min ? note.created_at : min),
    notes[0].created_at
  );

  const step2Done = responses.length > 0 || Boolean(reviewedAt);
  let step2Detail = null;
  if (responses.length > 0) {
    const plural = responses.length === 1 ? "" : "s";
    step2Detail = meeting
      ? `Call at ${formatTimeOnly(meeting.start)} · ${responses.length} response${plural}`
      : `${responses.length} response${plural}`;
  } else if (reviewedAt) {
    step2Detail = "Marked reviewed";
  }

  const step3Done = Boolean(flowAddedAt);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-card-border bg-card-bg p-5">
      <div className="flex flex-wrap items-center gap-4">
        <Step done label="Notes received" detail={formatShortDateTime(earliestNoteAt)} />
        <span className="text-text-faint">&mdash;</span>
        <Step done={step2Done} label="Reviewed" detail={step2Detail} />
        {Boolean(reviewedAt) && (
          <button
            type="button"
            onClick={onUndoReviewed}
            disabled={markingReviewed}
            className="-ml-2 text-xs font-medium text-text-primary hover:underline disabled:opacity-50"
          >
            Undo
          </button>
        )}
        <span className="text-text-faint">&mdash;</span>
        <Step done={step3Done} label="Added to Flow" detail={step3Done ? formatShortDateTime(flowAddedAt) : null} />
        {step3Done && (
          <button
            type="button"
            onClick={onUndoFlowAdded}
            disabled={markingFlowAdded}
            className="-ml-2 text-xs font-medium text-text-primary hover:underline disabled:opacity-50"
          >
            Undo
          </button>
        )}
      </div>

      {!step2Done ? (
        <button
          type="button"
          onClick={onMarkReviewed}
          disabled={markingReviewed}
          className="flex h-9 shrink-0 items-center justify-center rounded-lg bg-text-primary px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          Mark reviewed
        </button>
      ) : (
        !step3Done && (
          <button
            type="button"
            onClick={onMarkFlowAdded}
            disabled={markingFlowAdded}
            className="flex h-9 shrink-0 items-center justify-center rounded-lg bg-text-primary px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            Mark added to Flow
          </button>
        )
      )}
    </div>
  );
}
