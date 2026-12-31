"use client";

import { useEffect, useRef, useState } from "react";
import FlagTag from "@/components/flag-tag";

function buildRowFlagEntries(directorNotes, clientNotes, flags) {
  const directorNoteIds = new Set(directorNotes.map((note) => note.id));
  const clientNoteIds = new Set(clientNotes.map((note) => note.id));
  const rowNoteIds = new Set([...directorNoteIds, ...clientNoteIds]);

  const relevantFlags = flags.filter((flag) => rowNoteIds.has(flag.note_id));
  const consumed = new Set();
  const entries = [];

  for (const flag of relevantFlags) {
    if (consumed.has(flag.id)) continue;

    const isDirector = directorNoteIds.has(flag.note_id);

    if (flag.flag_type === "director_vs_client") {
      const partner = relevantFlags.find(
        (other) =>
          other.id !== flag.id &&
          !consumed.has(other.id) &&
          other.flag_type === "director_vs_client" &&
          ((isDirector && clientNoteIds.has(other.note_id)) ||
            (!isDirector && directorNoteIds.has(other.note_id)))
      );
      if (partner) {
        consumed.add(flag.id);
        consumed.add(partner.id);
        entries.push({ ...flag, noteLabel: "both notes" });
        continue;
      }
    }

    consumed.add(flag.id);
    entries.push({ ...flag, noteLabel: isDirector ? "director note" : "client note" });
  }

  return entries;
}

function NoteCell({ notes, shots, onDeleteNote, onEditNote, onMoveNote, deletingId }) {
  if (notes.length === 0) {
    return <span className="text-text-faint">—</span>;
  }

  return (
    <div className="flex flex-col gap-2">
      {notes.map((note) => (
        <NoteItem
          key={note.id}
          note={note}
          shots={shots}
          onDeleteNote={onDeleteNote}
          onEditNote={onEditNote}
          onMoveNote={onMoveNote}
          deleting={deletingId === note.id}
        />
      ))}
    </div>
  );
}

function NoteItem({ note, shots, onDeleteNote, onEditNote, onMoveNote, deleting }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mode, setMode] = useState("view"); // view | edit | move
  const [draftText, setDraftText] = useState(note.note_text);
  const [moveTarget, setMoveTarget] = useState(note.shot_code ?? "GENERAL");
  const [saving, setSaving] = useState(false);

  function handleDelete() {
    setMenuOpen(false);
    if (window.confirm("Delete this note? This can't be undone.")) {
      onDeleteNote(note.id);
    }
  }

  function startEdit() {
    setDraftText(note.note_text);
    setMode("edit");
    setMenuOpen(false);
  }

  function startMove() {
    setMoveTarget(note.shot_code ?? "GENERAL");
    setMode("move");
    setMenuOpen(false);
  }

  async function saveEdit() {
    const trimmed = draftText.trim();
    if (!trimmed) return;

    setSaving(true);
    try {
      await onEditNote(note.id, trimmed);
      setMode("view");
    } finally {
      setSaving(false);
    }
  }

  async function confirmMove() {
    setSaving(true);
    try {
      await onMoveNote(note.id, moveTarget);
      setMode("view");
    } finally {
      setSaving(false);
    }
  }

  if (mode === "edit") {
    return (
      <div className="flex flex-col gap-2">
        <textarea
          autoFocus
          value={draftText}
          onChange={(event) => setDraftText(event.target.value)}
          rows={3}
          disabled={saving}
          className="w-full rounded-lg border border-secondary-border p-2 text-sm text-text-primary focus:outline-none disabled:opacity-50"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={saveEdit}
            disabled={saving}
            className="flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-white disabled:opacity-50"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setMode("view")}
            disabled={saving}
            className="flex h-8 items-center justify-center rounded-lg border border-secondary-border px-3 text-xs font-medium text-text-primary disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (mode === "move") {
    return (
      <div className="flex flex-col gap-2">
        <select
          value={moveTarget}
          onChange={(event) => setMoveTarget(event.target.value)}
          disabled={saving}
          className="h-8 rounded-lg border border-secondary-border px-2 text-sm text-text-primary disabled:opacity-50"
        >
          <option value="GENERAL">General</option>
          {shots.map((shotCode) => (
            <option key={shotCode} value={shotCode}>
              {shotCode}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={confirmMove}
            disabled={saving}
            className="flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-white disabled:opacity-50"
          >
            Move
          </button>
          <button
            type="button"
            onClick={() => setMode("view")}
            disabled={saving}
            className="flex h-8 items-center justify-center rounded-lg border border-secondary-border px-3 text-xs font-medium text-text-primary disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start justify-between gap-1">
      <p className={`text-sm text-text-primary ${deleting ? "opacity-50" : ""}`}>
        {note.note_text}
      </p>
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label="Note actions"
          disabled={deleting}
          onClick={() => setMenuOpen((open) => !open)}
          className="flex h-6 w-6 items-center justify-center rounded text-text-faint hover:bg-page-bg hover:text-text-primary disabled:opacity-50"
        >
          ⋯
        </button>
        {menuOpen && (
          <div className="absolute right-0 top-7 z-10 w-44 rounded-lg border border-card-border bg-card-bg py-1 shadow-sm">
            <button
              type="button"
              onClick={startEdit}
              className="block w-full px-3 py-1.5 text-left text-sm text-text-primary hover:bg-page-bg"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={startMove}
              className="block w-full px-3 py-1.5 text-left text-sm text-text-primary hover:bg-page-bg"
            >
              Move to another shot
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="block w-full px-3 py-1.5 text-left text-sm text-text-primary hover:bg-page-bg"
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function FlagsCell({ entries }) {
  if (entries.length === 0) {
    return <span className="text-text-faint">—</span>;
  }

  return (
    <div className="flex flex-col gap-3">
      {entries.map((entry) => {
        const isSoft = entry.confidence === "medium" || entry.confidence === "low";
        const noteLabel = isSoft ? `${entry.noteLabel} check` : entry.noteLabel;

        return (
          <div key={entry.id} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <FlagTag
                flagType={entry.flag_type}
                confidence={entry.confidence}
                department={
                  entry.flag_type === "other_department"
                    ? entry.flag_detail.match(/Needs ([^:]+):/)?.[1]
                    : undefined
                }
              />
              <span className="text-xs text-text-secondary">{noteLabel}</span>
            </div>
            <p className="text-[13px] text-text-secondary">{entry.flag_detail}</p>
          </div>
        );
      })}
    </div>
  );
}

function ResponseCell({ shotCode, initialText, onSaveResponse }) {
  const [text, setText] = useState(initialText ?? "");
  const [status, setStatus] = useState("idle"); // idle | saving | saved | error
  const textRef = useRef(initialText ?? "");
  const savedTextRef = useRef(initialText ?? "");
  const timerRef = useRef(null);
  const textareaRef = useRef(null);

  function resize() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }

  useEffect(() => {
    resize();
  }, [text]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  // Reads from a ref (not the `text` state closure) so the save that was
  // scheduled by an earlier keystroke still picks up the latest value —
  // a setTimeout callback otherwise captures the text from the render it
  // was scheduled in, one keystroke behind by the time it fires.
  async function save() {
    const latest = textRef.current;
    if (latest === savedTextRef.current) return;

    setStatus("saving");
    try {
      await onSaveResponse(shotCode, latest);
      savedTextRef.current = latest;
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  function handleChange(event) {
    const value = event.target.value;
    textRef.current = value;
    setText(value);
    setStatus((current) => (current === "error" ? "error" : "idle"));
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(save, 1500);
  }

  function handleBlur() {
    clearTimeout(timerRef.current);
    save();
  }

  return (
    <div className="flex flex-col gap-1">
      <textarea
        ref={textareaRef}
        value={text}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder="Add response…"
        rows={1}
        className="w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-sm text-text-primary placeholder:text-text-faint focus:outline-none focus:ring-0"
      />
      {status === "saved" && <span className="text-xs text-text-faint">Saved</span>}
      {status === "error" && (
        <button
          type="button"
          onClick={save}
          className="text-left text-xs text-red-600 hover:underline"
        >
          Not saved, retry
        </button>
      )}
    </div>
  );
}

export default function NotesTable({
  shots,
  notes,
  flags,
  responses,
  onSaveResponse,
  onDeleteNote,
  onEditNote,
  onMoveNote,
  deletingId,
}) {
  const rows = [
    { shotCode: "GENERAL", label: "General" },
    ...shots.map((shotCode) => ({ shotCode, label: shotCode })),
  ];

  const responseByShot = new Map(
    responses.map((response) => [response.shot_code, response.response_text])
  );

  return (
    <div className="mx-auto w-full max-w-[1360px] overflow-x-auto rounded-xl border border-card-border bg-card-bg">
      <table className="w-full min-w-[920px] text-sm">
        <thead>
          <tr className="border-b border-card-border text-left text-text-secondary">
            <th className="w-[9%] px-4 py-3 font-medium">Shot</th>
            <th className="w-[25%] px-4 py-3 font-medium">Director</th>
            <th className="w-[25%] px-4 py-3 font-medium">Client</th>
            <th className="w-[23%] bg-runner-flags-header px-4 py-3 font-medium">Runner&apos;s flags</th>
            <th className="w-[18%] px-4 py-3 font-medium">Response</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const rowNotes = notes.filter((note) => note.shot_code === row.shotCode);
            const directorNotes = rowNotes.filter(
              (note) => note.note_source === "director"
            );
            const clientNotes = rowNotes.filter((note) => note.note_source === "client");
            const isEmpty = rowNotes.length === 0;
            const flagEntries = buildRowFlagEntries(directorNotes, clientNotes, flags);

            return (
              <tr
                key={row.shotCode}
                className={`border-b border-card-border align-top last:border-b-0 ${
                  isEmpty ? "bg-page-bg/60" : ""
                }`}
              >
                <td className="px-4 py-3 font-medium text-text-primary">{row.label}</td>
                {isEmpty ? (
                  <td colSpan={3} className="px-4 py-3 text-text-faint">
                    No notes this pass
                  </td>
                ) : (
                  <>
                    <td className="px-4 py-3">
                      <NoteCell
                        notes={directorNotes}
                        shots={shots}
                        onDeleteNote={onDeleteNote}
                        onEditNote={onEditNote}
                        onMoveNote={onMoveNote}
                        deletingId={deletingId}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <NoteCell
                        notes={clientNotes}
                        shots={shots}
                        onDeleteNote={onDeleteNote}
                        onEditNote={onEditNote}
                        onMoveNote={onMoveNote}
                        deletingId={deletingId}
                      />
                    </td>
                    <td className="bg-runner-flags-cell px-4 py-3">
                      <FlagsCell entries={flagEntries} />
                    </td>
                  </>
                )}
                <td className="px-4 py-3">
                  <ResponseCell
                    shotCode={row.shotCode}
                    initialText={responseByShot.get(row.shotCode) ?? ""}
                    onSaveResponse={onSaveResponse}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
