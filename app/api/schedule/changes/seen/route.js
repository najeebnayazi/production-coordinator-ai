import { NextResponse } from "next/server";
import { isVercel, markScheduleChangesSeen, getUnseenScheduleChanges } from "@/lib/db";

// Marks one change, or every underlying row of a grouped change, as seen.
export async function POST(request) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter(Number.isInteger) : [];

    if (ids.length === 0) {
      return NextResponse.json({ error: "ids must be a non-empty array." }, { status: 400 });
    }

    markScheduleChangesSeen(ids);

    return NextResponse.json({ unseen: getUnseenScheduleChanges() });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't mark that change seen." },
      { status: 500 }
    );
  }
}
