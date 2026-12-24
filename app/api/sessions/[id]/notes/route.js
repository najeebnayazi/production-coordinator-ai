import { NextResponse } from "next/server";
import {
  isVercel,
  getReviewSessionById,
  getShotsForEpisode,
  getNotesForSession,
  insertNote,
  touchNotesChanged,
  markScheduleNotesInIfExists,
} from "@/lib/db";
import { reconcileShotCode } from "@/lib/notesIntake";

const VALID_SOURCES = new Set(["director", "client"]);
const VALID_CONFIDENCES = new Set(["high", "medium", "low"]);

function isValidItem(item) {
  return (
    item &&
    typeof item === "object" &&
    (typeof item.shotCode === "string" || item.shotCode === null) &&
    typeof item.noteText === "string" &&
    VALID_CONFIDENCES.has(item.matchConfidence) &&
    typeof item.matchReason === "string"
  );
}

export async function GET(request, { params }) {
  if (isVercel) {
    return NextResponse.json({ demo: true, notes: [], shots: [] });
  }

  const { id } = await params;
  const session = getReviewSessionById(Number(id));

  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const shots = getShotsForEpisode(session.show_code, session.episode_code);
  const notes = getNotesForSession(session.id);

  return NextResponse.json({ demo: false, notes, shots });
}

// Saves already-reviewed items (from the analyze step, possibly edited by
// the coordinator) — never calls the AI, never analyzes anything.
export async function POST(request, { params }) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const { id } = await params;
    const session = getReviewSessionById(Number(id));

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const body = await request.json();
    const source = body.source?.toString().trim().toLowerCase();
    const items = body.items;

    if (!VALID_SOURCES.has(source)) {
      return NextResponse.json(
        { error: "source must be 'director' or 'client'." },
        { status: 400 }
      );
    }
    if (!Array.isArray(items) || items.length === 0 || !items.every(isValidItem)) {
      return NextResponse.json(
        { error: "items must be a non-empty array of reviewed notes." },
        { status: 400 }
      );
    }

    const shots = getShotsForEpisode(session.show_code, session.episode_code);
    const validShotCodes = new Set(shots);

    const hadNotesBefore = getNotesForSession(session.id).length > 0;

    for (const item of items) {
      // Re-apply the "not in Flow shot list" safety net at save time too —
      // not just right after the AI replies — since this route is the only
      // thing that actually writes to the database.
      const reconciled = reconcileShotCode(
        {
          shot_code: item.shotCode,
          note_text: item.noteText,
          match_confidence: item.matchConfidence,
          match_reason: item.matchReason,
        },
        validShotCodes
      );

      insertNote({
        reviewSessionId: session.id,
        shotCode: reconciled.shotCode,
        noteSource: source,
        noteText: reconciled.noteText,
        matchConfidence: reconciled.matchConfidence,
        matchReason: reconciled.matchReason,
      });
    }

    const notesChangedAt = touchNotesChanged(session.id);

    // Automatic "Notes in": the first time notes land on this pass, mark
    // the matching schedule deadline done (done_at = now). No-op if this
    // pass already had notes, or no such deadline exists in the schedule.
    if (!hadNotesBefore) {
      markScheduleNotesInIfExists({
        episode: `${session.show_code}_${session.episode_code}`,
        department: session.department,
        milestone: session.milestone,
      });
    }

    const notes = getNotesForSession(session.id);
    return NextResponse.json({ added: items.length, notes, shots, notesChangedAt });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't save these notes." },
      { status: 500 }
    );
  }
}
