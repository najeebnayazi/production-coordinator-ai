import { NextResponse } from "next/server";
import { isVercel, markAllScheduleChangesSeen } from "@/lib/db";

export async function POST() {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    markAllScheduleChangesSeen();
    return NextResponse.json({ unseen: [] });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't mark changes seen." },
      { status: 500 }
    );
  }
}
