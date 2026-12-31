import { NextResponse } from "next/server";
import { isVercel, setTodoDismissed } from "@/lib/db";

// Dismisses (or restores) one Dashboard to-do item. Undo is just calling
// this again with dismissed: false.
export async function POST(request) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const { kind, episode, department, milestone, dueDate, dismissed } = body;

    if (
      typeof kind !== "string" ||
      !kind ||
      typeof episode !== "string" ||
      !episode ||
      typeof department !== "string" ||
      !department ||
      typeof milestone !== "string" ||
      !milestone ||
      typeof dismissed !== "boolean"
    ) {
      return NextResponse.json(
        { error: "kind, episode, department, milestone and dismissed (boolean) are required." },
        { status: 400 }
      );
    }

    setTodoDismissed({ kind, episode, department, milestone, dueDate: dueDate ?? "" }, dismissed);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update that." },
      { status: 500 }
    );
  }
}
