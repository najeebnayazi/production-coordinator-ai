"use client";

import { useState } from "react";
import Link from "next/link";
import FlagTag from "@/components/flag-tag";
import NotesTable from "@/components/notes-table";
import AddNotesPanel from "@/components/add-notes-panel";

function formatPreparedAt(value) {
  if (!value) return null;

  const [datePart, timePart] = value.split(" ");
  const today = new Date().toISOString().slice(0, 10);
  const time = timePart?.slice(0, 5) ?? "";

  return datePart === today ? `today, ${time}` : `on ${datePart}, ${time}`;
}

export default function SessionWorkspace({
  session,
  initialShots,
  initialNotes,
  initialFlags,
  initialResponses,
  initialFollowups,
  otherPasses,
}) {
  const [shots, setShots] = useState(initialShots);
  const [notes, setNotes] = useState(initialNotes);
  const [flags, setFlags] = useState(initialFlags);
  const [responses, setResponses] = useState(initialResponses);
  const [flagsPreparedAt, setFlagsPreparedAt] = useState(session.flags_prepared_at);
  const [notesChangedAt, setNotesChangedAt] = useState(session.notes_changed_at);
  const [reviewedAt, setReviewedAt] = useState(session.reviewed_at);
  const [markingReviewed, setMarkingReviewed] = useState(false);
  const [flowAddedAt, setFlowAddedAt] = useState(session.flow_added_at);
  const [markingFlowAdded, setMarkingFlowAdded] = useState(false);
  const [followups, setFollowups] = useState(initialFollowups);
  const [followupsPreparedAt, setFollowupsPreparedAt] = useState(session.followups_prepared_at);
  const [responsesChangedAt, setResponsesChangedAt] = useState(session.responses_changed_at);
  const [togglingFollowupIds, setTogglingFollowupIds] = useState(() => new Set());

  const [panelOpen, setPanelOpen] = useState(false);
  const [includeFlagsInDownload, setIncludeFlagsInDownload] = useState(false);

  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState("");
  const [prepareProblems, setPrepareProblems] = useState([]);

  const [preparingFollowups, setPreparingFollowups] = useState(false);
  const [followupsError, setFollowupsError] = useState("");
  const [followupsProblems, setFollowupsProblems] = useState([]);

  const [deletingId, setDeletingId] = useState(null);

  async function handlePrepareFlags() {
    setPreparing(true);
    setPrepareError("");
    setPrepareProblems([]);

    try {
      const res = await fetch(`/api/sessions/${session.id}/flags`, { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't prepare this session for review.");
      }

      setFlags(data.flags);
      setPrepareProblems(data.problems ?? []);
      setFlagsPreparedAt(data.flagsPreparedAt);
    } catch (err) {
      setPrepareError(err.message);
    } finally {
      setPreparing(false);
    }
  }

  async function handleDeleteNote(noteId) {
    setDeletingId(noteId);

    try {
      const res = await fetch(`/api/sessions/${session.id}/notes/${noteId}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't delete that note.");
      }

      setNotes(data.notes);
      setNotesChangedAt(data.notesChangedAt);
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleEditNote(noteId, noteText) {
    const res = await fetch(`/api/sessions/${session.id}/notes/${noteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ noteText }),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error ?? "Couldn't save that note.");
    }

    setNotes(data.notes);
    setNotesChangedAt(data.notesChangedAt);
  }

  async function handleMoveNote(noteId, shotCode) {
    const res = await fetch(`/api/sessions/${session.id}/notes/${noteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shotCode }),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error ?? "Couldn't move that note.");
    }

    setNotes(data.notes);
    setNotesChangedAt(data.notesChangedAt);
  }

  async function handleSaveResponse(shotCode, responseText) {
    const res = await fetch(`/api/sessions/${session.id}/responses`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shotCode, responseText }),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error ?? "Couldn't save that response.");
    }

    setResponses((prev) => {
      const withoutShot = prev.filter((response) => response.shot_code !== shotCode);
      return data.deleted
        ? withoutShot
        : [...withoutShot, { shot_code: shotCode, response_text: responseText, updated_at: data.updatedAt }];
    });
    setResponsesChangedAt(data.responsesChangedAt);
  }

  function handleNotesSaved(newNotes, newShots, newNotesChangedAt) {
    setNotes(newNotes);
    setShots(newShots);
    if (newNotesChangedAt) setNotesChangedAt(newNotesChangedAt);
  }

  async function handleToggleReviewed() {
    setMarkingReviewed(true);

    try {
      const res = await fetch(`/api/sessions/${session.id}/reviewed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewed: !reviewedAt }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't update review status.");
      }

      setReviewedAt(data.reviewedAt);
    } catch (err) {
      alert(err.message);
    } finally {
      setMarkingReviewed(false);
    }
  }

  async function handleToggleFlowAdded() {
    setMarkingFlowAdded(true);

    try {
      const res = await fetch(`/api/sessions/${session.id}/flow-added`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ added: !flowAddedAt }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't update that.");
      }

      setFlowAddedAt(data.flowAddedAt);
    } catch (err) {
      alert(err.message);
    } finally {
      setMarkingFlowAdded(false);
    }
  }

  async function handlePrepareFollowups() {
    setPreparingFollowups(true);
    setFollowupsError("");
    setFollowupsProblems([]);

    try {
      const res = await fetch(`/api/sessions/${session.id}/followups`, { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't prepare follow-ups for this session.");
      }

      setFollowups(data.followups);
      setFollowupsProblems(data.problems ?? []);
      setFollowupsPreparedAt(data.followupsPreparedAt);
    } catch (err) {
      setFollowupsError(err.message);
    } finally {
      setPreparingFollowups(false);
    }
  }

  async function handleToggleFollowupDone(followup) {
    setTogglingFollowupIds((prev) => new Set(prev).add(followup.id));

    try {
      const res = await fetch(`/api/sessions/${session.id}/followups/${followup.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !followup.done_at }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't update that follow-up.");
      }

      setFollowups((prev) =>
        prev.map((f) => (f.id === followup.id ? { ...f, done_at: data.doneAt } : f))
      );
    } catch (err) {
      alert(err.message);
    } finally {
      setTogglingFollowupIds((prev) => {
        const next = new Set(prev);
        next.delete(followup.id);
        return next;
      });
    }
  }

  const flaggedShotCodes = new Set();
  const noteShotById = new Map(notes.map((note) => [note.id, note.shot_code]));
  for (const flag of flags) {
    const shotCode = noteShotById.get(flag.note_id);
    if (shotCode) flaggedShotCodes.add(shotCode);
  }

  const flagTypeCounts = new Map();
  for (const flag of flags) {
    flagTypeCounts.set(flag.flag_type, (flagTypeCounts.get(flag.flag_type) ?? 0) + 1);
  }

  const preparedLabel = formatPreparedAt(flagsPreparedAt);
  const followupsPreparedLabel = formatPreparedAt(followupsPreparedAt);
  const isReviewed = responses.length > 0 || Boolean(reviewedAt);

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-6 p-8">
      <nav className="text-sm text-text-secondary">
        <Link href="/notes" className="hover:text-text-primary">
          Sessions
        </Link>{" "}
        / {session.show_code} {session.episode_code}
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-text-primary">
            {session.show_code} {session.episode_code}
          </h1>
          <p className="text-sm text-text-secondary">
            {session.department} {session.milestone} review
          </p>

          {otherPasses.length > 1 && (
            <div className="inline-flex rounded-lg border border-secondary-border p-0.5">
              {otherPasses.map((pass) => (
                <Link
                  key={pass.id}
                  href={`/sessions/${pass.id}`}
                  className={`rounded-md px-3 py-1 text-sm font-medium ${
                    pass.id === session.id
                      ? "bg-primary text-white"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {pass.milestone}
                </Link>
              ))}
            </div>
          )}

          <p className="text-sm text-text-secondary">
            {shots.length} shot{shots.length === 1 ? "" : "s"} &middot; {notes.length} note
            {notes.length === 1 ? "" : "s"}
          </p>

          {notes.length > 0 &&
            (reviewedAt ? (
              <p className="text-sm">
                <span className="font-medium text-[#1F5E2A]">
                  Reviewed on {reviewedAt.slice(0, 10)}
                </span>{" "}
                <button
                  type="button"
                  onClick={handleToggleReviewed}
                  disabled={markingReviewed}
                  className="text-primary hover:underline disabled:opacity-50"
                >
                  Undo
                </button>
              </p>
            ) : (
              <button
                type="button"
                onClick={handleToggleReviewed}
                disabled={markingReviewed}
                className="self-start text-sm font-medium text-primary hover:underline disabled:opacity-50"
              >
                Mark reviewed
              </button>
            ))}

          {isReviewed &&
            (flowAddedAt ? (
              <p className="text-sm">
                <span className="font-medium text-[#1F5E2A]">
                  Added to Flow on {flowAddedAt.slice(0, 10)}
                </span>{" "}
                <button
                  type="button"
                  onClick={handleToggleFlowAdded}
                  disabled={markingFlowAdded}
                  className="text-primary hover:underline disabled:opacity-50"
                >
                  Undo
                </button>
              </p>
            ) : (
              <button
                type="button"
                onClick={handleToggleFlowAdded}
                disabled={markingFlowAdded}
                className="self-start text-sm font-medium text-primary hover:underline disabled:opacity-50"
              >
                Add notes to Flow
              </button>
            ))}
        </div>

        <div className="flex flex-col items-end gap-2">
          <p className="text-sm text-text-secondary">
            {preparedLabel ? `Flags prepared ${preparedLabel}` : "Flags not prepared yet"}
            {" · "}
            {followupsPreparedLabel ? `Follow-ups prepared ${followupsPreparedLabel}` : "Follow-ups not prepared yet"}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrepareFlags}
              disabled={preparing}
              className="flex h-10 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-4 text-sm font-medium text-text-primary disabled:opacity-50"
            >
              {preparing
                ? "Preparing..."
                : flagsPreparedAt
                ? "Refresh AI flags"
                : "Prepare flags"}
            </button>
            <button
              type="button"
              onClick={handlePrepareFollowups}
              disabled={preparingFollowups}
              className="flex h-10 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-4 text-sm font-medium text-text-primary disabled:opacity-50"
            >
              {preparingFollowups
                ? "Preparing..."
                : followupsPreparedAt
                ? "Refresh follow-ups"
                : "Prepare follow-ups"}
            </button>
            <div className="flex items-center gap-2 rounded-lg border border-secondary-border bg-card-bg pl-1">
              <a
                href={`/api/sessions/${session.id}/notes/export${
                  includeFlagsInDownload ? "?flags=1" : ""
                }`}
                download
                className="flex h-10 items-center justify-center px-3 text-sm font-medium text-text-primary"
              >
                Download sheet
              </a>
              <label className="flex items-center gap-1.5 border-l border-secondary-border px-3 text-xs text-text-secondary">
                <input
                  type="checkbox"
                  checked={includeFlagsInDownload}
                  onChange={(event) => setIncludeFlagsInDownload(event.target.checked)}
                  className="h-3.5 w-3.5"
                />
                Include AI flags
              </label>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              className="flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-white"
            >
              + Add notes
            </button>
          </div>
        </div>
      </div>

      {prepareError && <p className="text-sm text-red-600">{prepareError}</p>}
      {prepareProblems.length > 0 && (
        <div className="rounded-lg border border-card-border bg-card-bg p-3 text-sm">
          <p className="font-medium text-text-primary">
            {prepareProblems.length} issue{prepareProblems.length === 1 ? "" : "s"} with the
            AI&apos;s reply:
          </p>
          <ul className="list-inside list-disc text-text-secondary">
            {prepareProblems.map((problem, i) => (
              <li key={i}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      {followupsError && <p className="text-sm text-red-600">{followupsError}</p>}
      {followupsProblems.length > 0 && (
        <div className="rounded-lg border border-card-border bg-card-bg p-3 text-sm">
          <p className="font-medium text-text-primary">
            {followupsProblems.length} issue{followupsProblems.length === 1 ? "" : "s"} with the
            AI&apos;s reply:
          </p>
          <ul className="list-inside list-disc text-text-secondary">
            {followupsProblems.map((problem, i) => (
              <li key={i}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-card-border bg-card-bg p-5">
        <p className="text-sm text-text-primary">
          {flags.length} AI flag{flags.length === 1 ? "" : "s"} on {flaggedShotCodes.size} shot
          {flaggedShotCodes.size === 1 ? "" : "s"} to refer to during the review.
        </p>
        {flagTypeCounts.size > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            {[...flagTypeCounts.entries()].map(([flagType, count]) => (
              <div key={flagType} className="flex items-center gap-1.5">
                <FlagTag flagType={flagType} confidence="high" />
                <span className="text-sm text-text-secondary">{count}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block h-4 w-8 rounded-full"
                style={{ border: "1px dashed #5F5E5A" }}
              />
              <span className="text-xs text-text-secondary">Dashed = check</span>
            </div>
          </div>
        )}
      </div>

      {notesChangedAt && flagsPreparedAt && notesChangedAt > flagsPreparedAt && (
        <p className="-mt-3 text-sm text-text-secondary">
          Notes have changed since flags were prepared.{" "}
          <button
            type="button"
            onClick={handlePrepareFlags}
            className="text-primary hover:underline"
          >
            Refresh AI flags
          </button>
        </p>
      )}

      {followupsPreparedAt && (
        <div className="flex flex-col gap-2 rounded-xl border border-card-border bg-card-bg p-5">
          <p className="text-sm text-text-primary">
            {followups.length === 0
              ? "No follow-ups."
              : `${followups.length} follow-up${followups.length === 1 ? "" : "s"}.`}
          </p>
          {followups.length > 0 && (
            <ul className="flex flex-col gap-2">
              {followups.map((followup) => (
                <li
                  key={followup.id}
                  className="flex items-start justify-between gap-3 border-t border-card-border pt-2 first:border-t-0 first:pt-0"
                >
                  <div className="flex flex-col gap-0.5">
                    <p className="text-sm text-text-primary">
                      <span className="font-medium">{followup.owner}</span> &middot;{" "}
                      {followup.action} &middot; {followup.shots.join(", ")}
                    </p>
                    <p className="text-xs text-text-secondary">&ldquo;{followup.reason}&rdquo;</p>
                  </div>
                  {followup.done_at ? (
                    <span className="flex shrink-0 items-center gap-2 text-xs">
                      <span className="font-medium text-[#1F5E2A]">Done</span>
                      <button
                        type="button"
                        onClick={() => handleToggleFollowupDone(followup)}
                        disabled={togglingFollowupIds.has(followup.id)}
                        className="text-primary hover:underline disabled:opacity-50"
                      >
                        Undo
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleFollowupDone(followup)}
                      disabled={togglingFollowupIds.has(followup.id)}
                      className="shrink-0 text-xs font-medium text-primary hover:underline disabled:opacity-50"
                    >
                      Done
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {responsesChangedAt && followupsPreparedAt && responsesChangedAt > followupsPreparedAt && (
        <p className="-mt-3 text-sm text-text-secondary">
          Responses have changed since follow-ups were prepared.{" "}
          <button
            type="button"
            onClick={handlePrepareFollowups}
            className="text-primary hover:underline"
          >
            Refresh follow-ups
          </button>
        </p>
      )}

      <NotesTable
        shots={shots}
        notes={notes}
        flags={flags}
        responses={responses}
        onSaveResponse={handleSaveResponse}
        onDeleteNote={handleDeleteNote}
        onEditNote={handleEditNote}
        onMoveNote={handleMoveNote}
        deletingId={deletingId}
      />

      <AddNotesPanel
        isOpen={panelOpen}
        onClose={() => setPanelOpen(false)}
        session={session}
        shots={shots}
        notes={notes}
        onSaved={handleNotesSaved}
      />
    </div>
  );
}
