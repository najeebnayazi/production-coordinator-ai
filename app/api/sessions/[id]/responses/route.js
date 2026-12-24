import { NextResponse } from "next/server";
import { isVercel, getReviewSessionById, upsertShotResponse, touchResponsesChanged } from "@/lib/db";

// Saves (or, if blank, deletes) the response for one shot in this session.
export async function PUT(request, { params }) {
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
    const shotCode = body.shotCode;
    const responseText = body.responseText;

    if (typeof shotCode !== "string" || !shotCode) {
      return NextResponse.json({ error: "shotCode is required." }, { status: 400 });
    }
    if (typeof responseText !== "string") {
      return NextResponse.json({ error: "responseText must be a string." }, { status: 400 });
    }

    const updatedAt = upsertShotResponse(session.id, shotCode, responseText);
    const responsesChangedAt = touchResponsesChanged(session.id);
    return NextResponse.json({ updatedAt, deleted: updatedAt === null, responsesChangedAt });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't save that response." },
      { status: 500 }
    );
  }
}
