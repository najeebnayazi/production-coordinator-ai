import { NextResponse } from "next/server";
import { isVercel, getReviewSessionById, setSessionReviewed } from "@/lib/db";

// Toggles a session pass's explicit reviewed_at — independent of whether
// any note has a response. Undo is just calling this again with
// reviewed: false.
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
    if (typeof body.reviewed !== "boolean") {
      return NextResponse.json({ error: "reviewed (boolean) is required." }, { status: 400 });
    }

    const reviewedAt = setSessionReviewed(session.id, body.reviewed);
    return NextResponse.json({ reviewedAt });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update review status." },
      { status: 500 }
    );
  }
}
