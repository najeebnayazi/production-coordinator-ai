"use client";

import { useEffect, useRef, useState } from "react";
import { REVIEW_ATTENDEES } from "@/lib/constants";
import {
  defaultTitle,
  defaultAgendaText,
  computeEndLocal,
  buildICSFile,
  buildGoogleCalendarUrl,
  buildMeetingUid,
  icsFileName,
} from "@/lib/notesReviewCall";

function buildInitialForm(item, existingMeeting) {
  if (existingMeeting) {
    return {
      title: existingMeeting.title,
      date: existingMeeting.start.slice(0, 10),
      startTime: existingMeeting.start.slice(11, 16),
      durationMinutes: String(
        Math.round(
          (new Date(existingMeeting.end) - new Date(existingMeeting.start)) / 60000
        )
      ),
      attendees: existingMeeting.attendees,
      agenda: existingMeeting.agenda,
    };
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return {
    title: defaultTitle(item),
    date: item.due_date,
    startTime: "10:00",
    durationMinutes: "60",
    attendees: REVIEW_ATTENDEES[item.department] ?? [],
    agenda: defaultAgendaText(item, origin),
  };
}

// One dialog instance, shared by the Prep list and the Updates card's
// Today group — the parent only mounts this when a deadline is active, and
// unmounts it (resetting all state) when the dialog closes.
export default function NotesReviewCallDialog({ item, existingMeeting, onRequestClose, onSaved }) {
  const dialogRef = useRef(null);
  const [form, setForm] = useState(() => buildInitialForm(item, existingMeeting));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function removeAttendee(email) {
    setForm((f) => ({ ...f, attendees: f.attendees.filter((a) => a.email !== email) }));
  }

  async function save() {
    const start = `${form.date}T${form.startTime}:00`;
    const end = computeEndLocal(start, Number(form.durationMinutes));
    const payload = {
      type: "notes_review",
      episode: item.episode,
      department: item.department,
      milestone: item.milestone,
      title: form.title.trim(),
      start,
      end,
      attendees: form.attendees,
      agenda: form.agenda,
    };

    const res = await fetch("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Couldn't save this call.");

    onSaved(data.meetings);
    return payload;
  }

  async function handleDownloadIcs() {
    setSaving(true);
    setError("");
    try {
      const payload = await save();
      const ics = buildICSFile({
        uid: buildMeetingUid(item),
        start: payload.start,
        end: payload.end,
        title: payload.title,
        agenda: payload.agenda,
        attendees: payload.attendees,
      });
      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = icsFileName(item);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleOpenGoogle() {
    setSaving(true);
    setError("");
    try {
      const payload = await save();
      window.open(buildGoogleCalendarUrl(payload), "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const canAct = Boolean(form.title.trim() && form.date && form.startTime && Number(form.durationMinutes) > 0);

  return (
    <dialog
      ref={dialogRef}
      onClose={onRequestClose}
      className="w-full max-w-md rounded-xl border border-card-border bg-card-bg p-0 text-text-primary backdrop:bg-black/40"
    >
      <div className="flex max-h-[85vh] flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-text-primary">Set up notes review call</p>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="text-sm text-text-secondary hover:underline"
          >
            Close
          </button>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-text-primary">Title</span>
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            className="h-10 rounded-lg border border-secondary-border px-3 text-text-primary"
          />
        </label>

        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-sm font-medium text-text-primary">Date</span>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              className="h-10 rounded-lg border border-secondary-border px-3 text-text-primary"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-text-primary">Start</span>
            <input
              type="time"
              value={form.startTime}
              onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
              className="h-10 rounded-lg border border-secondary-border px-3 text-text-primary"
            />
          </label>
          <label className="flex w-20 flex-col gap-1">
            <span className="text-sm font-medium text-text-primary">Mins</span>
            <input
              type="number"
              min={5}
              step={5}
              value={form.durationMinutes}
              onChange={(e) => setForm((f) => ({ ...f, durationMinutes: e.target.value }))}
              className="h-10 rounded-lg border border-secondary-border px-3 text-text-primary"
            />
          </label>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-text-primary">Attendees</span>
          {form.attendees.length === 0 ? (
            <p className="text-sm text-text-secondary">No attendees.</p>
          ) : (
            <div className="flex flex-col gap-1">
              {form.attendees.map((attendee) => (
                <div
                  key={attendee.email}
                  className="flex items-center justify-between gap-2 rounded-lg border border-secondary-border px-3 py-1.5"
                >
                  <span className="text-sm text-text-secondary">
                    {attendee.name}{" "}
                    <span className="text-text-faint">
                      ({attendee.role}) &lt;{attendee.email}&gt;
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAttendee(attendee.email)}
                    className="shrink-0 text-xs font-medium text-text-faint hover:text-red-600"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-text-primary">Agenda</span>
          <textarea
            value={form.agenda}
            onChange={(e) => setForm((f) => ({ ...f, agenda: e.target.value }))}
            rows={4}
            className="rounded-lg border border-secondary-border px-3 py-2 text-sm text-text-primary"
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleDownloadIcs}
            disabled={saving || !canAct}
            className="flex h-9 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-4 text-sm font-medium text-text-primary disabled:opacity-50"
          >
            Download .ics
          </button>
          <button
            type="button"
            onClick={handleOpenGoogle}
            disabled={saving || !canAct}
            className="flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            Open in Google Calendar
          </button>
        </div>
      </div>
    </dialog>
  );
}
