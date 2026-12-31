import { NextResponse } from "next/server";
import { isVercel, getReviewSessionById, setFollowupDone, setFollowupDismissed } from "@/lib/db";

// Toggles one follow-up's done or "Not needed" state, scoped to its
// session. Undo is just calling this again with the same field false.
// Pass exactly one of done/dismissed per request.
export async function POST(request, { params }) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const { id, followupId } = await params;
    const session = getReviewSessionById(Number(id));

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const body = await request.json();
    const hasDone = typeof body.done === "boolean";
    const hasDismissed = typeof body.dismissed === "boolean";

    if (hasDone === hasDismissed) {
      return NextResponse.json(
        { error: "Exactly one of done or dismissed (boolean) is required." },
        { status: 400 }
      );
    }

    if (hasDone) {
      const doneAt = setFollowupDone(session.id, Number(followupId), body.done);
      return NextResponse.json({ doneAt, dismissedAt: null });
    }

    const dismissedAt = setFollowupDismissed(session.id, Number(followupId), body.dismissed);
    return NextResponse.json({ doneAt: null, dismissedAt });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update that follow-up." },
      { status: 500 }
    );
  }
}
