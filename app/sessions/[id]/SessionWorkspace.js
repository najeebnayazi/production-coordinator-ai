"use client";

import { useState } from "react";
import Link from "next/link";
import NotesTable from "@/components/notes-table";
import AddNotesPanel from "@/components/add-notes-panel";
import ReviewProgress from "@/components/review-progress";
import RunnerReviewPanel from "@/components/runner-review-panel";

export default function SessionWorkspace({
  session,
  initialShots,
  initialNotes,
  initialFlags,
  initialResponses,
  initialFollowups,
  otherPasses,
  meeting,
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

  async function handleSetFollowupStatus(followup, body) {
    setTogglingFollowupIds((prev) => new Set(prev).add(followup.id));

    try {
      const res = await fetch(`/api/sessions/${session.id}/followups/${followup.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't update that follow-up.");
      }

      setFollowups((prev) =>
        prev.map((f) => (f.id === followup.id ? { ...f, done_at: data.doneAt, dismissed_at: data.dismissedAt } : f))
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

  const episodeLabel = `${session.show_code}_${session.episode_code}`;

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-6 p-8">
      <nav className="text-sm text-text-secondary">
        <Link href="/notes" className="hover:text-text-primary hover:underline">
          Notes reviews
        </Link>{" "}
        / {episodeLabel}
      </nav>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-text-primary">
          {episodeLabel} &middot; {session.department} {session.milestone}
        </h1>
        <p className="text-sm text-text-faint">
          {episodeLabel} &middot; {shots.length} shot{shots.length === 1 ? "" : "s"} &middot; {notes.length} note
          {notes.length === 1 ? "" : "s"}
        </p>

        {otherPasses.length > 1 && (
          <div className="inline-flex w-fit rounded-lg border border-secondary-border p-0.5">
            {otherPasses.map((pass) => (
              <Link
                key={pass.id}
                href={`/sessions/${pass.id}`}
                className={`rounded-md px-3 py-1 text-sm font-medium ${
                  pass.id === session.id
                    ? "bg-text-primary text-white"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {pass.milestone}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-start justify-end gap-4">
        <div className="flex items-center gap-2">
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
              Include Runner&apos;s flags
            </label>
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="flex h-10 items-center justify-center rounded-lg bg-text-primary px-4 text-sm font-medium text-white"
          >
            + Add notes
          </button>
        </div>
      </div>

      <ReviewProgress
        notes={notes}
        responses={responses}
        reviewedAt={reviewedAt}
        flowAddedAt={flowAddedAt}
        meeting={meeting}
        onMarkReviewed={handleToggleReviewed}
        onUndoReviewed={handleToggleReviewed}
        markingReviewed={markingReviewed}
        onMarkFlowAdded={handleToggleFlowAdded}
        onUndoFlowAdded={handleToggleFlowAdded}
        markingFlowAdded={markingFlowAdded}
      />

      <RunnerReviewPanel
        flags={flags}
        flaggedShotCount={flaggedShotCodes.size}
        flagTypeCounts={flagTypeCounts}
        notesChangedAt={notesChangedAt}
        flagsPreparedAt={flagsPreparedAt}
        preparing={preparing}
        prepareError={prepareError}
        prepareProblems={prepareProblems}
        onPrepareFlags={handlePrepareFlags}
        responses={responses}
        followups={followups}
        followupsPreparedAt={followupsPreparedAt}
        responsesChangedAt={responsesChangedAt}
        preparingFollowups={preparingFollowups}
        followupsError={followupsError}
        followupsProblems={followupsProblems}
        togglingFollowupIds={togglingFollowupIds}
        onPrepareFollowups={handlePrepareFollowups}
        onFollowupDone={(f) => handleSetFollowupStatus(f, { done: true })}
        onFollowupNotNeeded={(f) => handleSetFollowupStatus(f, { dismissed: true })}
        onFollowupUndo={(f) => handleSetFollowupStatus(f, f.done_at ? { done: false } : { dismissed: false })}
      />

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
