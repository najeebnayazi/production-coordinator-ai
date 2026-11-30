import { NextResponse } from "next/server";
import { isVercel, getConnectionTestMessage } from "@/lib/db";

export async function GET() {
  if (isVercel) {
    return NextResponse.json({
      demo: true,
      message: "Demo mode: no local database",
    });
  }

  try {
    const message = getConnectionTestMessage();
    return NextResponse.json({ demo: false, message });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't read from the local database." },
      { status: 500 }
    );
  }
}
