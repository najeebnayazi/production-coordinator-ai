"use client";

import { useRef, useState } from "react";

const SOURCES = ["director", "client"];

// Visibility depends only on the shot code, never on confidence — a
// confirmed note has already passed coordinator checking regardless of
// how confident the AI originally was.
function isGeneral(note) {
  return note.shot_code === "GENERAL";
}

function isMatched(note) {
  return !!note.shot_code && note.shot_code !== "GENERAL";
}

function shotLabel(shotCode) {
  if (shotCode === "GENERAL") return "GENERAL";
  if (!shotCode) return "No shot assigned yet";
  return shotCode;
}

// A pending item matches a note already saved for this session — same
// source, same shot, same text — so confirming it would create a duplicate.
function isDuplicateNote(item, notes) {
  return notes.some(
    (note) =>
      note.note_source === item.source &&
      note.shot_code === item.shotCode &&
      note.note_text.trim() === item.noteText.trim()
  );
}

// A pending item can't be confirmed until it has a shot (or GENERAL) and
// isn't a duplicate of something already saved. Returns why, or null.
function blockedReason(item, notes) {
  if (item.shotCode === null) {
    return "Choose a shot or GENERAL before confirming.";
  }
  if (isDuplicateNote(item, notes)) {
    return "This looks like a duplicate of a note already saved for this session.";
  }
  return null;
}

export default function NotesWorkspace({
  session,
  initialShots,
  initialNotes,
  initialFlags,
}) {
  const [shots, setShots] = useState(initialShots);
  const [notes, setNotes] = useState(initialNotes);
  const [flags, setFlags] = useState(initialFlags);

  const [source, setSource] = useState("");
  const [notesText, setNotesText] = useState("");

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState("");

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState("");
  const [prepareProblems, setPrepareProblems] = useState([]);

  // Items the AI has analyzed but that are NOT yet saved to the database.
  const [pendingItems, setPendingItems] = useState([]);
  const nextTempId = useRef(1);

  const [editingTempId, setEditingTempId] = useState(null);
  const [draftText, setDraftText] = useState("");
  const [draftShot, setDraftShot] = useState("");

  const [savingTempId, setSavingTempId] = useState(null);
  const [confirmingAll, setConfirmingAll] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  const [deletingId, setDeletingId] = useState(null);

  const fileInputRef = useRef(null);

  async function handleUploadFile() {
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setUploadError("Choose a file first.");
      return;
    }

    setUploading(true);
    setUploadError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`/api/sessions/${session.id}/notes/convert`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't read that file.");
      }

      setNotesText(data.text);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleAnalyze() {
    setAnalyzeError("");

    if (!source) {
      setAnalyzeError("Choose a source first.");
      return;
    }
    if (!notesText.trim()) {
      setAnalyzeError("Paste or upload some notes text first.");
      return;
    }

    setAnalyzing(true);

    try {
      const res = await fetch(`/api/sessions/${session.id}/notes/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, notesText }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't analyze these notes.");
      }

      const newItems = data.items.map((item) => ({
        tempId: nextTempId.current++,
        source,
        shotCode: item.shotCode,
        noteText: item.noteText,
        matchConfidence: item.matchConfidence,
        matchReason: item.matchReason,
      }));

      setPendingItems((prev) => [...prev, ...newItems]);
      setNotesText("");
    } catch (err) {
      setAnalyzeError(err.message);
    } finally {
      setAnalyzing(false);
    }
  }

  function handleStartEdit(item) {
    setEditingTempId(item.tempId);
    setDraftText(item.noteText);
    setDraftShot(item.shotCode ?? "");
  }

  function handleCancelEdit() {
    setEditingTempId(null);
  }

  function handleSaveEdit() {
    setPendingItems((prev) =>
      prev.map((item) =>
        item.tempId === editingTempId
          ? {
              ...item,
              noteText: draftText.trim(),
              shotCode: draftShot || null,
              matchConfidence: "high",
              matchReason: "Set by coordinator",
            }
          : item
      )
    );
    setEditingTempId(null);
  }

  function handleDiscard(tempId) {
    setPendingItems((prev) => prev.filter((item) => item.tempId !== tempId));
  }

  function handleDiscardAll() {
    setPendingItems([]);
    setEditingTempId(null);
    setConfirmError("");
  }

  async function saveItems(itemsToSave) {
    // All pending items being saved together must share one source value —
    // true by construction here, since every item is tagged with the
    // source chosen at the time it was analyzed.
    const res = await fetch(`/api/sessions/${session.id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: itemsToSave[0].source,
        items: itemsToSave.map(({ shotCode, noteText, matchConfidence, matchReason }) => ({
          shotCode,
          noteText,
          matchConfidence,
          matchReason,
        })),
      }),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error ?? "Couldn't save these notes.");
    }

    setNotes(data.notes);
    setShots(data.shots);
  }

  async function handleConfirmOne(tempId) {
    const item = pendingItems.find((i) => i.tempId === tempId);
    if (!item) return;

    setConfirmError("");
    setSavingTempId(tempId);

    try {
      await saveItems([item]);
      setPendingItems((prev) => prev.filter((i) => i.tempId !== tempId));
    } catch (err) {
      setConfirmError(err.message);
    } finally {
      setSavingTempId(null);
    }
  }

  async function handleConfirmAll() {
    if (pendingItems.length === 0) return;
    // Defensive guard: never bulk-save a note with no shot set, or a
    // duplicate of one already saved — the button should already be
    // disabled in that case.
    if (pendingItems.some((item) => blockedReason(item, notes) !== null)) return;

    setConfirmError("");
    setConfirmingAll(true);

    // Items may come from different sources (e.g. director then client
    // analyzed separately) — group and save per source.
    const bySource = pendingItems.reduce((groups, item) => {
      (groups[item.source] ??= []).push(item);
      return groups;
    }, {});

    try {
      for (const group of Object.values(bySource)) {
        await saveItems(group);
      }
      setPendingItems([]);
    } catch (err) {
      setConfirmError(err.message);
    } finally {
      setConfirmingAll(false);
    }
  }

  async function handleDelete(noteId) {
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
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  async function handlePrepareForReview() {
    setPreparing(true);
    setPrepareError("");
    setPrepareProblems([]);

    try {
      const res = await fetch(`/api/sessions/${session.id}/flags`, {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't prepare this session for review.");
      }

      setFlags(data.flags);
      setPrepareProblems(data.problems ?? []);
    } catch (err) {
      setPrepareError(err.message);
    } finally {
      setPreparing(false);
    }
  }

  const general = notes.filter(isGeneral);
  const generalDirector = general.filter((n) => n.note_source === "director");
  const generalClient = general.filter((n) => n.note_source === "client");

  const matched = notes.filter(isMatched);
  const matchedByShot = shots
    .map((shotCode) => ({
      shotCode,
      notes: matched.filter((n) => n.shot_code === shotCode),
    }))
    .filter((group) => group.notes.length > 0);

  // A pending note with no shot set, or a duplicate of one already saved,
  // must be resolved or discarded before Confirm All can run — otherwise
  // it slips through the one step meant to catch it.
  const hasBlockedItems = pendingItems.some(
    (item) => blockedReason(item, notes) !== null
  );
  const bulkActionsLoading = confirmingAll || savingTempId !== null;
  const showTopBulkActions = pendingItems.length > 4;

  return (
    <div className="flex flex-col flex-1 items-center gap-8 p-16">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-2xl font-semibold">Review Session #{session.id}</h1>
        <p className="text-sm text-black/60 dark:text-white/60">
          {session.show_code} {session.episode_code} &middot; {session.department}{" "}
          &middot; Pass {session.pass_number}
        </p>
      </div>

      <div className="flex w-full max-w-2xl flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/10">
        <div>
          <p className="font-semibold">Add notes</p>
          <p className="text-sm text-black/60 dark:text-white/60">
            Paste an email or spreadsheet rows below, or upload a file instead.
          </p>
        </div>

        <label className="flex flex-col gap-1 pb-3">
          <span className="text-sm font-medium">Source</span>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="w-48 rounded border border-black/20 px-3 py-2 dark:border-white/20 dark:bg-black"
          >
            <option value="">Who&apos;s giving the note?</option>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {s === "director" ? "Director" : "Client"}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-3">
          <input ref={fileInputRef} type="file" accept=".xlsx,.csv" />
          <button
            onClick={handleUploadFile}
            disabled={uploading}
            className="rounded bg-black px-3 py-1.5 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {uploading ? "Reading file..." : "Upload Notes Sheet"}
          </button>
        </div>
        {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}

        <div className="flex items-center gap-3 py-1">
          <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
          <span className="text-xs font-semibold uppercase text-black/40 dark:text-white/40">
            Or
          </span>
          <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
        </div>

        <textarea
          value={notesText}
          onChange={(e) => setNotesText(e.target.value)}
          rows={8}
          placeholder="Paste notes text here..."
          className="rounded border border-black/20 px-3 py-2 font-mono text-sm dark:border-white/20 dark:bg-black"
        />

        <button
          onClick={handleAnalyze}
          disabled={analyzing}
          className="self-start rounded bg-green-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {analyzing ? "Analysing..." : "Analyse Notes"}
        </button>
        {analyzeError && <p className="text-sm text-red-600">{analyzeError}</p>}
      </div>

      {pendingItems.length > 0 && (
        <div className="flex w-full max-w-2xl flex-col gap-3 rounded border border-blue-400 bg-blue-50 p-4 dark:border-blue-700 dark:bg-blue-900/20">
          <div>
            <p className="font-semibold">Review analysed notes</p>
            <p className="text-sm text-black/60 dark:text-white/60">
              These {pendingItems.length} note{pendingItems.length === 1 ? "" : "s"}{" "}
              {pendingItems.length === 1 ? "has" : "have"} been analysed but not saved
              yet. Check each one below, then confirm it to add it to this session.
            </p>
          </div>

          {showTopBulkActions && (
            <>
              <BulkActions
                onConfirmAll={handleConfirmAll}
                onDiscardAll={handleDiscardAll}
                confirmingAll={confirmingAll}
                loadingDisabled={bulkActionsLoading}
                confirmBlocked={hasBlockedItems}
              />
              {confirmError && <p className="text-sm text-red-600">{confirmError}</p>}
            </>
          )}

          <div className="flex flex-col gap-2">
            {pendingItems.map((item) => {
              const itemBlockedReason = blockedReason(item, notes);

              return (
              <div
                key={item.tempId}
                className={
                  itemBlockedReason
                    ? "flex flex-col gap-2 rounded border border-yellow-400 bg-yellow-50 p-3 dark:border-yellow-700 dark:bg-yellow-900/20"
                    : "flex flex-col gap-2 rounded border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-black"
                }
              >
                {editingTempId === item.tempId ? (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium">Note text</span>
                      <textarea
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        rows={3}
                        className="rounded border border-black/20 px-2 py-1 text-sm dark:border-white/20 dark:bg-black"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium">Shot</span>
                      <select
                        value={draftShot}
                        onChange={(e) => setDraftShot(e.target.value)}
                        className="w-56 rounded border border-black/20 px-2 py-1 text-sm dark:border-white/20 dark:bg-black"
                      >
                        <option value="">No shot assigned</option>
                        <option value="GENERAL">GENERAL (whole-episode note)</option>
                        {shots.map((shotCode) => (
                          <option key={shotCode} value={shotCode}>
                            {shotCode}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex gap-2">
                      <button
                        onClick={handleSaveEdit}
                        className="rounded bg-black px-3 py-1 text-sm text-white dark:bg-white dark:text-black"
                      >
                        Save Edit
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="rounded border border-black/20 px-3 py-1 text-sm dark:border-white/20"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium capitalize">{item.source}</p>
                    <p className="text-sm">
                      <strong>{shotLabel(item.shotCode)}</strong>: {item.noteText}
                    </p>
                    <p className="text-xs text-black/60 dark:text-white/60">
                      AI confidence: {item.matchConfidence}
                      {item.matchConfidence !== "high" && item.matchReason && (
                        <> &middot; {item.matchReason}</>
                      )}
                    </p>
                    {itemBlockedReason && (
                      <p className="text-xs font-medium text-yellow-800 dark:text-yellow-300">
                        {itemBlockedReason}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleStartEdit(item)}
                        className="rounded border border-black/20 px-3 py-1 text-sm dark:border-white/20"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleConfirmOne(item.tempId)}
                        disabled={
                          savingTempId === item.tempId ||
                          confirmingAll ||
                          !!itemBlockedReason
                        }
                        title={itemBlockedReason ?? undefined}
                        className="rounded bg-black px-3 py-1 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
                      >
                        {savingTempId === item.tempId ? "Saving..." : "Confirm"}
                      </button>
                      <button
                        onClick={() => handleDiscard(item.tempId)}
                        disabled={savingTempId === item.tempId || confirmingAll}
                        className="rounded border border-red-400 px-3 py-1 text-sm text-red-600 disabled:opacity-50"
                      >
                        Discard
                      </button>
                    </div>
                  </>
                )}
              </div>
              );
            })}
          </div>

          <BulkActions
            onConfirmAll={handleConfirmAll}
            onDiscardAll={handleDiscardAll}
            confirmingAll={confirmingAll}
            loadingDisabled={bulkActionsLoading}
            confirmBlocked={hasBlockedItems}
          />
          {confirmError && <p className="text-sm text-red-600">{confirmError}</p>}
        </div>
      )}

      <div className="flex w-full max-w-2xl items-center gap-3">
        <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
        <span className="text-xs font-semibold uppercase text-black/40 dark:text-white/40">
          Saved notes
        </span>
        <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
      </div>

      <div className="flex items-center gap-3">
        <a
          href={`/api/sessions/${session.id}/notes/export`}
          download
          className="rounded border border-black/20 px-3 py-1.5 text-sm dark:border-white/20"
        >
          Download Notes Sheet
        </a>
        <button
          onClick={handlePrepareForReview}
          disabled={preparing}
          className="rounded bg-black px-3 py-1.5 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          {preparing ? "Preparing..." : "Prepare for Review"}
        </button>
      </div>
      {prepareError && (
        <p className="max-w-2xl text-sm text-red-600">{prepareError}</p>
      )}
      {prepareProblems.length > 0 && (
        <div className="w-full max-w-2xl rounded border border-yellow-400 bg-yellow-50 p-3 text-sm dark:border-yellow-700 dark:bg-yellow-900/20">
          <p className="font-medium">
            {prepareProblems.length} issue
            {prepareProblems.length === 1 ? "" : "s"} with the AI&apos;s reply:
          </p>
          <ul className="list-inside list-disc">
            {prepareProblems.map((problem, i) => (
              <li key={i}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex w-full max-w-2xl flex-col gap-3">
        <h2 className="text-lg font-semibold">General notes</h2>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Director</p>
          {generalDirector.length === 0 && (
            <p className="text-sm text-black/60 dark:text-white/60">None.</p>
          )}
          {generalDirector.map((note) => (
            <NoteRow
              key={note.id}
              note={note}
              flags={flags.filter((flag) => flag.note_id === note.id)}
              onDelete={handleDelete}
              deleting={deletingId === note.id}
            />
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Client</p>
          {generalClient.length === 0 && (
            <p className="text-sm text-black/60 dark:text-white/60">None.</p>
          )}
          {generalClient.map((note) => (
            <NoteRow
              key={note.id}
              note={note}
              flags={flags.filter((flag) => flag.note_id === note.id)}
              onDelete={handleDelete}
              deleting={deletingId === note.id}
            />
          ))}
        </div>
      </div>

      <div className="flex w-full max-w-2xl flex-col gap-4">
        <h2 className="text-lg font-semibold">Notes by shot</h2>
        {matchedByShot.length === 0 && (
          <p className="text-sm text-black/60 dark:text-white/60">
            No notes assigned to a shot yet.
          </p>
        )}
        {matchedByShot.map((group) => (
          <div key={group.shotCode} className="flex flex-col gap-2">
            <p className="text-sm font-medium">{group.shotCode}</p>
            {group.notes.map((note) => (
              <NoteRow
                key={note.id}
                note={note}
                flags={flags.filter((flag) => flag.note_id === note.id)}
                onDelete={handleDelete}
                deleting={deletingId === note.id}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function BulkActions({
  onConfirmAll,
  onDiscardAll,
  confirmingAll,
  loadingDisabled,
  confirmBlocked,
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <button
          onClick={onConfirmAll}
          disabled={loadingDisabled || confirmBlocked}
          className="rounded bg-green-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {confirmingAll ? "Saving all..." : "Confirm All Notes Are Correct"}
        </button>
        <button
          onClick={onDiscardAll}
          disabled={loadingDisabled}
          className="rounded border border-red-400 px-4 py-2 text-red-600 disabled:opacity-50"
        >
          Discard All Notes
        </button>
      </div>
      {confirmBlocked && (
        <p className="text-xs text-black/60 dark:text-white/60">
          Resolve every flagged note below — missing shot or possible duplicate —
          or discard it, before confirming all.
        </p>
      )}
    </div>
  );
}

function NoteRow({ note, flags = [], onDelete, deleting }) {
  return (
    <div className="flex flex-col gap-2 rounded border border-black/10 p-2 text-sm dark:border-white/10">
      <div className="flex items-start justify-between gap-3">
        <p>
          <span className="font-medium capitalize">{note.note_source}:</span>{" "}
          {note.note_text}
        </p>
        <button
          onClick={() => onDelete(note.id)}
          disabled={deleting}
          className="shrink-0 rounded border border-red-400 px-2 py-1 text-xs text-red-600 disabled:opacity-50"
        >
          Delete
        </button>
      </div>
      {flags.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-black/10 pt-2 dark:border-white/10">
          {flags.map((flag) => (
            <li
              key={flag.id}
              className="rounded border border-orange-400 bg-orange-50 px-2 py-1 text-xs dark:border-orange-700 dark:bg-orange-900/20"
            >
              <span className="font-medium">{flag.flag_type}</span>: {flag.flag_detail} (
              {flag.confidence}
              {flag.is_edited === 1 ? ", edited" : ""})
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
