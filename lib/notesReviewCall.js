// Pure logic for the "Set up notes review call" dialog — building the
// default title/agenda, the .ics file text, and the Google Calendar link.
// No DB access, so this runs the same on the server (resolving the
// matching review session) and the client (the dialog itself).

import { formatShortDate } from "@/lib/scheduleChanges";

// "Pass 2" -> 2, "Pass 1" -> 1, "Blocking" / "Final" / "Outline" -> null
// (those milestones have no numbered pass, so there's never a matching
// review session to link to).
export function parsePassNumber(milestone) {
  const match = /pass\s*(\d+)/i.exec(milestone);
  return match ? Number(match[1]) : null;
}

export function meetingKey({ type, episode, department, milestone }) {
  return `${type}|${episode}|${department}|${milestone}`;
}

export function defaultTitle({ episode, department, milestone }) {
  return `${episode} ${department} ${milestone} – Notes Review`;
}

// `reviewSessionId` is resolved server-side (lib/db.js's findReviewSession)
// before this item ever reaches the client — null when no session matches
// this episode/department/pass yet.
export function defaultAgendaText({ episode, department, milestone, reviewSessionId }, origin) {
  const header = `${episode} ${department} ${milestone}`;
  const sessionLine =
    reviewSessionId != null
      ? `Notes session: ${origin}/sessions/${reviewSessionId}`
      : "Notes session not set up yet";
  return `${header}\n\n${sessionLine}`;
}

export function icsFileName({ episode, department, milestone }) {
  return `${episode} ${department} ${milestone} Notes Review.ics`;
}

export function buildMeetingUid({ episode, department, milestone }) {
  const slug = `${episode}-${department}-${milestone}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `notes-review-${slug}@production-coordinator.local`;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

// A JS Date's absolute instant, formatted as iCalendar/Google's UTC form:
// "YYYYMMDDTHHMMSSZ".
export function formatUTCStamp(date) {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

// A Date's local wall-clock time, as the naive "YYYY-MM-DDTHH:MM:SS"
// string the meetings table stores start/end as.
export function toLocalDateTimeString(date) {
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
  );
}

// `startLocal` has no timezone designator, so `new Date(...)` parses it as
// local wall-clock time — the same convention lib/today.js uses for dates.
export function computeEndLocal(startLocal, durationMinutes) {
  const start = new Date(startLocal);
  return toLocalDateTimeString(new Date(start.getTime() + durationMinutes * 60000));
}

export function formatMeetingWhen(startLocal) {
  return `${formatShortDate(startLocal.slice(0, 10))}, ${startLocal.slice(11, 16)}`;
}

// RFC 5545 §3.3.11 TEXT escaping — backslash first, so escaping the other
// characters doesn't double-escape the backslashes it just inserted.
function escapeICSText(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

// RFC 5545 §3.1 line folding: no logical line may exceed 75 octets: later
// lines each start with a single space, which itself counts toward that
// line's 75. Splits on UTF-8 byte boundaries (never inside a multi-byte
// character) via TextEncoder/TextDecoder — Buffer isn't available in the
// browser, where this also runs.
function foldLine(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;

  const decoder = new TextDecoder();
  const parts = [];
  let start = 0;
  let limit = 75;
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length);
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    parts.push(decoder.decode(bytes.slice(start, end)));
    start = end;
    limit = 74;
  }
  return parts.join("\r\n ");
}

// A full VCALENDAR/VEVENT as CRLF-joined text. METHOD:PUBLISH so importing
// it is read-only to calendar apps — they never try to email ATTENDEEs.
export function buildICSFile({ uid, start, end, title, agenda, attendees }) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Production Coordinator AI//Notes Review//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${formatUTCStamp(new Date())}`,
    `DTSTART:${formatUTCStamp(new Date(start))}`,
    `DTEND:${formatUTCStamp(new Date(end))}`,
    `SUMMARY:${escapeICSText(title)}`,
    `DESCRIPTION:${escapeICSText(agenda)}`,
    ...attendees.map(
      (attendee) =>
        `ATTENDEE;CN="${attendee.name.replace(/"/g, "'")}";ROLE=REQ-PARTICIPANT:mailto:${attendee.email}`
    ),
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export function buildGoogleCalendarUrl({ title, start, end, agenda, attendees }) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${formatUTCStamp(new Date(start))}/${formatUTCStamp(new Date(end))}`,
    details: agenda,
  });
  if (attendees.length > 0) {
    params.set("add", attendees.map((attendee) => attendee.email).join(","));
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
