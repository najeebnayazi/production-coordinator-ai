import { NextResponse } from "next/server";
import { isVercel, upsertMeeting } from "@/lib/db";

const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

// Creates or updates the single meeting for a deadline (keyed by type +
// episode + department + milestone) — used by the "Set up notes review
// call" dialog's Download .ics / Open in Google Calendar actions, which
// both save before acting so the record is never left stale.
export async function POST(request) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const { type, episode, department, milestone, title, start, end, attendees, agenda } = body;

    if (
      typeof type !== "string" ||
      !type ||
      typeof episode !== "string" ||
      !episode ||
      typeof department !== "string" ||
      !department ||
      typeof milestone !== "string" ||
      !milestone ||
      typeof title !== "string" ||
      !title.trim() ||
      typeof start !== "string" ||
      !DATETIME_RE.test(start) ||
      typeof end !== "string" ||
      !DATETIME_RE.test(end) ||
      !Array.isArray(attendees) ||
      !attendees.every(
        (a) => a && typeof a.name === "string" && typeof a.email === "string"
      ) ||
      typeof agenda !== "string"
    ) {
      return NextResponse.json(
        { error: "A valid type, episode, department, milestone, title, start, end, attendees and agenda are required." },
        { status: 400 }
      );
    }

    if (end <= start) {
      return NextResponse.json({ error: "End must be after start." }, { status: 400 });
    }

    const meetings = upsertMeeting({
      type,
      episode,
      department,
      milestone,
      title: title.trim(),
      start,
      end,
      attendees,
      agenda,
    });

    return NextResponse.json({ meetings });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't save this call." },
      { status: 500 }
    );
  }
}
