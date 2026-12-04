import { NextResponse } from "next/server";
import {
  isVercel,
  getReviewSessionById,
  getNotesForSession,
  deleteNote,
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

    const notes = getNotesForSession(session.id);
    return NextResponse.json({ notes });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't delete that note." },
      { status: 500 }
    );
  }
}
