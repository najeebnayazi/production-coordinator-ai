import { NextResponse } from "next/server";
import { isVercel, setScheduleDone, getScheduleDoneMap } from "@/lib/db";

const VALID_TYPES = new Set(["delivery", "notes"]);

// Toggles a single deadline's done status. Undo is just calling this again
// with done: false — nothing is ever deleted except the done mark itself.
export async function POST(request) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const { episode, department, milestone, type, done } = body;

    if (
      typeof episode !== "string" ||
      typeof department !== "string" ||
      typeof milestone !== "string" ||
      !VALID_TYPES.has(type) ||
      typeof done !== "boolean"
    ) {
      return NextResponse.json(
        { error: "episode, department, milestone, type, and done (boolean) are required." },
        { status: 400 }
      );
    }

    setScheduleDone({ episode, department, milestone, type }, done);

    return NextResponse.json({ done: getScheduleDoneMap() });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update that deadline." },
      { status: 500 }
    );
  }
}
