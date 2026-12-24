import { NextResponse } from "next/server";
import { isVercel, getReviewSessionById, setFollowupDone } from "@/lib/db";

// Toggles one follow-up's done state, scoped to its session. Undo is
// just calling this again with done: false.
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
    if (typeof body.done !== "boolean") {
      return NextResponse.json({ error: "done (boolean) is required." }, { status: 400 });
    }

    const doneAt = setFollowupDone(session.id, Number(followupId), body.done);
    return NextResponse.json({ doneAt });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update that follow-up." },
      { status: 500 }
    );
  }
}
