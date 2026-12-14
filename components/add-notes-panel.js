"use client";

import { useEffect, useRef, useState } from "react";

const SOURCES = ["director", "client"];

function isDuplicateNote(item, notes) {
  return notes.some(
    (note) =>
      note.note_source === item.source &&
      note.shot_code === item.shotCode &&
      note.note_text.trim() === item.noteText.trim()
  );
}

function groupItems(items, notes) {
  const needsShot = [];
  const checkMatch = [];
  const ready = [];

  for (const item of items) {
    if (item.shotCode === null) {
      needsShot.push(item);
    } else if (
      item.matchConfidence !== "high" ||
      isDuplicateNote(item, notes)
    ) {
      checkMatch.push(item);
    } else {
      ready.push(item);
    }
  }

  return { needsShot, checkMatch, ready };
}

function checkReason(item, notes) {
  if (isDuplicateNote(item, notes)) {
    return "This looks like a duplicate of a note already saved for this session.";
  }
  return item.matchReason;
}

export default function AddNotesPanel({ isOpen, onClose, session, shots, notes, onSaved }) {
  const [source, setSource] = useState("");
  const [notesText, setNotesText] = useState("");
  const [pasteExpanded, setPasteExpanded] = useState(false);

  const [uploadedFileName, setUploadedFileName] = useState("");
  const [uploadedRowCount, setUploadedRowCount] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState("");

  const [pendingItems, setPendingItems] = useState([]);
  const nextTempId = useRef(1);
  const [changingShotId, setChangingShotId] = useState(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const fileInputRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && isOpen) onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function loadFile(file) {
    if (!file) return;

    setUploading(true);
    setUploadError("");
    setUploadedFileName("");
    setUploadedRowCount(null);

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

      const rowCount = data.text ? data.text.split("\n").filter(Boolean).length : 0;
      setNotesText(data.text);
      setUploadedFileName(file.name);
      setUploadedRowCount(rowCount);
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    loadFile(file);
  }

  async function handleAnalyze() {
    setAnalyzeError("");

    if (!source) {
      setAnalyzeError("Choose who the notes are from first.");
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
      setUploadedFileName("");
      setUploadedRowCount(null);
      setPasteExpanded(false);
    } catch (err) {
      setAnalyzeError(err.message);
    } finally {
      setAnalyzing(false);
    }
  }

  function updateItem(tempId, updates) {
    setPendingItems((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, ...updates } : item))
    );
  }

  function handleAssignShot(tempId, shotCode) {
    if (!shotCode) return;
    updateItem(tempId, {
      shotCode,
      matchConfidence: "high",
      matchReason: "Set by coordinator",
    });
    setChangingShotId(null);
  }

  function handleLooksRight(tempId) {
    updateItem(tempId, { matchConfidence: "high", matchReason: "Set by coordinator" });
  }

  function handleDiscard(tempId) {
    setPendingItems((prev) => prev.filter((item) => item.tempId !== tempId));
  }

  function handleDiscardAll() {
    setPendingItems([]);
    setSaveError("");
  }

  async function handleSave() {
    const { needsShot, checkMatch, ready } = groupItems(pendingItems, notes);
    if (needsShot.length > 0 || checkMatch.length > 0 || ready.length === 0) return;

    setSaving(true);
    setSaveError("");

    try {
      const bySource = ready.reduce((groups, item) => {
        (groups[item.source] ??= []).push(item);
        return groups;
      }, {});

      let latestNotes = notes;
      let latestShots = shots;
      let latestNotesChangedAt = null;

      for (const group of Object.values(bySource)) {
        const res = await fetch(`/api/sessions/${session.id}/notes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: group[0].source,
            items: group.map(({ shotCode, noteText, matchConfidence, matchReason }) => ({
              shotCode,
              noteText,
              matchConfidence,
              matchReason,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Couldn't save these notes.");
        latestNotes = data.notes;
        latestShots = data.shots;
        latestNotesChangedAt = data.notesChangedAt;
      }

      onSaved(latestNotes, latestShots, latestNotesChangedAt);
      setPendingItems([]);
      onClose();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const { needsShot, checkMatch, ready } = groupItems(pendingItems, notes);
  const blockedCount = needsShot.length + checkMatch.length;
  const canSave = pendingItems.length > 0 && blockedCount === 0;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/30"
      />

      <div className="relative flex h-full w-[520px] flex-col overflow-y-auto border-l border-card-border bg-card-bg p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-text-primary">Add notes</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded text-text-secondary hover:bg-page-bg hover:text-text-primary"
          >
            ×
          </button>
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <p className="mb-1.5 text-sm font-medium text-text-primary">
              Who are the notes from?
            </p>
            <div className="inline-flex rounded-lg border border-secondary-border p-0.5">
              {SOURCES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSource(s)}
                  className={`rounded-md px-4 py-1.5 text-sm font-medium ${
                    source === s
                      ? "bg-primary text-white"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {s === "director" ? "Director" : "Client"}
                </button>
              ))}
            </div>
          </div>

          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-secondary-border bg-page-bg px-4 py-6 text-center"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(event) => loadFile(event.target.files?.[0])}
            />
            <p className="text-sm text-text-primary">
              {uploading
                ? "Reading file..."
                : "Drop an .xlsx or .csv file, or click to choose one"}
            </p>
            {uploadedFileName && (
              <p className="text-xs text-text-secondary">
                {uploadedFileName} &middot; {uploadedRowCount} row
                {uploadedRowCount === 1 ? "" : "s"} read
              </p>
            )}
            {uploadError && <p className="text-xs text-red-600">{uploadError}</p>}
          </div>

          {!pasteExpanded ? (
            <button
              type="button"
              onClick={() => setPasteExpanded(true)}
              className="self-start text-sm text-primary hover:underline"
            >
              Or paste an email instead
            </button>
          ) : (
            <textarea
              value={notesText}
              onChange={(event) => setNotesText(event.target.value)}
              rows={8}
              placeholder="Paste notes text here..."
              className="rounded-lg border border-secondary-border px-3 py-2 font-mono text-sm text-text-primary"
            />
          )}

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing}
            className="flex h-10 items-center justify-center rounded-lg bg-primary text-sm font-medium text-white disabled:opacity-50"
          >
            {analyzing ? "Analysing..." : "Analyse notes"}
          </button>
          {analyzeError && <p className="text-sm text-red-600">{analyzeError}</p>}

          {pendingItems.length > 0 && (
            <div className="flex flex-col gap-4 border-t border-card-border pt-5">
              <p className="text-sm font-semibold text-text-primary">
                Check before saving &middot; {pendingItems.length} note
                {pendingItems.length === 1 ? "" : "s"}
              </p>

              {needsShot.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold uppercase text-text-secondary">
                    Needs a shot
                  </p>
                  {needsShot.map((item) => (
                    <div
                      key={item.tempId}
                      className="flex flex-col gap-2 rounded-lg border p-3"
                      style={{ backgroundColor: "#FBE3DA20", borderColor: "#FBE3DA" }}
                    >
                      <p className="text-sm text-text-primary">{item.noteText}</p>
                      <div className="flex items-center gap-2">
                        <select
                          defaultValue=""
                          onChange={(event) =>
                            handleAssignShot(item.tempId, event.target.value)
                          }
                          className="h-8 rounded border border-secondary-border px-2 text-sm"
                        >
                          <option value="" disabled>
                            Choose a shot
                          </option>
                          <option value="GENERAL">GENERAL</option>
                          {shots.map((shotCode) => (
                            <option key={shotCode} value={shotCode}>
                              {shotCode}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleDiscard(item.tempId)}
                          className="h-8 rounded border border-secondary-border px-3 text-sm text-text-secondary"
                        >
                          Discard
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {checkMatch.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold uppercase text-text-secondary">
                    Check the match
                  </p>
                  {checkMatch.map((item) => (
                    <div
                      key={item.tempId}
                      className="flex flex-col gap-2 rounded-lg border p-3"
                      style={{ backgroundColor: "#FCEFCF40", borderColor: "#FCEFCF" }}
                    >
                      <p className="text-sm text-text-primary">
                        <strong>{item.shotCode}</strong>: {item.noteText}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {checkReason(item, notes)}
                      </p>
                      {changingShotId === item.tempId ? (
                        <select
                          defaultValue=""
                          onChange={(event) =>
                            handleAssignShot(item.tempId, event.target.value)
                          }
                          className="h-8 rounded border border-secondary-border px-2 text-sm"
                        >
                          <option value="" disabled>
                            Choose a shot
                          </option>
                          <option value="GENERAL">GENERAL</option>
                          {shots.map((shotCode) => (
                            <option key={shotCode} value={shotCode}>
                              {shotCode}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleLooksRight(item.tempId)}
                            className="h-8 rounded bg-text-primary px-3 text-sm text-white"
                          >
                            Looks right
                          </button>
                          <button
                            type="button"
                            onClick={() => setChangingShotId(item.tempId)}
                            className="h-8 rounded border border-secondary-border px-3 text-sm text-text-secondary"
                          >
                            Change shot
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {ready.length > 0 && (
                <div className="flex flex-col gap-1">
                  <p className="text-xs font-semibold uppercase text-text-secondary">
                    Ready
                  </p>
                  {ready.map((item) => (
                    <p key={item.tempId} className="text-sm text-text-primary">
                      <strong>{item.shotCode}</strong> — {item.noteText.split("\n")[0]}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {pendingItems.length > 0 && (
          <div className="mt-6 flex flex-col gap-2 border-t border-card-border pt-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={!canSave || saving}
                className="flex h-10 flex-1 items-center justify-center rounded-lg bg-primary text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : `Save ${ready.length} note${ready.length === 1 ? "" : "s"}`}
              </button>
              <button
                type="button"
                onClick={handleDiscardAll}
                className="flex h-10 items-center justify-center rounded-lg border border-secondary-border px-4 text-sm text-text-secondary"
              >
                Discard all
              </button>
            </div>
            {blockedCount > 0 && (
              <p className="text-xs text-text-secondary">
                {blockedCount} note{blockedCount === 1 ? "" : "s"} still need
                {blockedCount === 1 ? "s" : ""} a shot or a check before you can save.
              </p>
            )}
            {saveError && <p className="text-sm text-red-600">{saveError}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
