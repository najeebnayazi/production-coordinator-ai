import { NextResponse } from "next/server";
import {
  isVercel,
  getReviewSessionById,
  getShotsForEpisode,
  getNotesForSession,
  deleteNote,
  updateNoteText,
  moveNoteShot,
  touchNotesChanged,
} from "@/lib/db";

export async function DELETE(request, { params }) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const { id, noteId } = await params;
    const session = getReviewSessionById(Number(id));

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const deleted = deleteNote(session.id, Number(noteId));

    if (!deleted) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    const notesChangedAt = touchNotesChanged(session.id);
    const notes = getNotesForSession(session.id);
    return NextResponse.json({ notes, notesChangedAt });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't delete that note." },
      { status: 500 }
    );
  }
}

// Edits a note's text and/or moves it to another shot. AI flags are never
// touched here — they stay exactly as the AI set them.
export async function PATCH(request, { params }) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const { id, noteId } = await params;
    const session = getReviewSessionById(Number(id));

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const body = await request.json();
    const hasNoteText = typeof body.noteText === "string";
    const hasShotCode = typeof body.shotCode === "string";

    if (!hasNoteText && !hasShotCode) {
      return NextResponse.json(
        { error: "Provide noteText and/or shotCode to update." },
        { status: 400 }
      );
    }

    if (hasNoteText) {
      const trimmed = body.noteText.trim();
      if (!trimmed) {
        return NextResponse.json(
          { error: "Note text can't be empty." },
          { status: 400 }
        );
      }
      const updated = updateNoteText(session.id, Number(noteId), trimmed);
      if (!updated) {
        return NextResponse.json({ error: "Note not found." }, { status: 404 });
      }
    }

    if (hasShotCode) {
      const shots = getShotsForEpisode(session.show_code, session.episode_code);
      const validShotCodes = new Set(["GENERAL", ...shots]);
      if (!validShotCodes.has(body.shotCode)) {
        return NextResponse.json({ error: "That shot doesn't exist." }, { status: 400 });
      }
      const moved = moveNoteShot(session.id, Number(noteId), body.shotCode);
      if (!moved) {
        return NextResponse.json({ error: "Note not found." }, { status: 404 });
      }
    }

    const notesChangedAt = touchNotesChanged(session.id);
    const notes = getNotesForSession(session.id);
    return NextResponse.json({ notes, notesChangedAt });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update that note." },
      { status: 500 }
    );
  }
}
