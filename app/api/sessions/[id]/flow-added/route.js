import { NextResponse } from "next/server";
import { isVercel, getReviewSessionById, setSessionFlowAdded } from "@/lib/db";

// Toggles the plain-code "add notes to Flow" follow-up. Undo is just
// calling this again with added: false.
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
    if (typeof body.added !== "boolean") {
      return NextResponse.json({ error: "added (boolean) is required." }, { status: 400 });
    }

    const flowAddedAt = setSessionFlowAdded(session.id, body.added);
    return NextResponse.json({ flowAddedAt });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update that." },
      { status: 500 }
    );
  }
}
