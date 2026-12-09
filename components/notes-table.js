"use client";

import { useState } from "react";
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

function NoteCell({ notes, onDeleteNote, deletingId }) {
  if (notes.length === 0) {
    return <span className="text-text-faint">—</span>;
  }

  return (
    <div className="flex flex-col gap-2">
      {notes.map((note) => (
        <NoteItem
          key={note.id}
          note={note}
          onDeleteNote={onDeleteNote}
          deleting={deletingId === note.id}
        />
      ))}
    </div>
  );
}

function NoteItem({ note, onDeleteNote, deleting }) {
  const [menuOpen, setMenuOpen] = useState(false);

  function handleDelete() {
    setMenuOpen(false);
    if (window.confirm("Delete this note? This can't be undone.")) {
      onDeleteNote(note.id);
    }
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
          <div className="absolute right-0 top-7 z-10 w-32 rounded-lg border border-card-border bg-card-bg py-1 shadow-sm">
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

export default function NotesTable({ shots, notes, flags, onDeleteNote, deletingId }) {
  const rows = [
    { shotCode: "GENERAL", label: "General" },
    ...shots.map((shotCode) => ({ shotCode, label: shotCode })),
  ];

  return (
    <div className="mx-auto w-full max-w-[1360px] overflow-x-auto rounded-xl border border-card-border bg-card-bg">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-card-border text-left text-text-secondary">
            <th className="w-[11%] px-4 py-3 font-medium">Shot</th>
            <th className="w-[29%] px-4 py-3 font-medium">Director</th>
            <th className="w-[29%] px-4 py-3 font-medium">Client</th>
            <th className="w-[31%] px-4 py-3 font-medium">AI flags</th>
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
                      <NoteCell notes={directorNotes} onDeleteNote={onDeleteNote} deletingId={deletingId} />
                    </td>
                    <td className="px-4 py-3">
                      <NoteCell notes={clientNotes} onDeleteNote={onDeleteNote} deletingId={deletingId} />
                    </td>
                    <td className="px-4 py-3">
                      <FlagsCell entries={flagEntries} />
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
