import { NextResponse } from "next/server";
import {
  isVercel,
  getReviewSessionById,
  getShotsForEpisode,
  getNotesForSession,
  updateNoteShot,
  deleteNote,
} from "@/lib/db";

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
    const shotCode = body.shot_code?.toString().trim();

    if (!shotCode) {
      return NextResponse.json({ error: "shot_code is required." }, { status: 400 });
    }

    if (shotCode !== "GENERAL") {
      const validShotCodes = getShotsForEpisode(
        session.show_code,
        session.episode_code
      );
      if (!validShotCodes.includes(shotCode)) {
        return NextResponse.json(
          { error: "That shot isn't in this episode's shot list." },
          { status: 400 }
        );
      }
    }

    const updated = updateNoteShot(session.id, Number(noteId), shotCode);

    if (!updated) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    const notes = getNotesForSession(session.id);
    return NextResponse.json({ notes });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update that note." },
      { status: 500 }
    );
  }
}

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

    const notes = getNotesForSession(session.id);
    return NextResponse.json({ notes });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't delete that note." },
      { status: 500 }
    );
  }
}
