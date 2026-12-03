import { NextResponse } from "next/server";
import { isVercel, getShotCount } from "@/lib/db";

export async function GET(request) {
  if (isVercel) {
    return NextResponse.json({ demo: true, count: 0 });
  }

  const { searchParams } = new URL(request.url);
  const showCode = searchParams.get("show_code")?.trim();
  const episodeCode = searchParams.get("episode_code")?.trim();

  if (!showCode || !episodeCode) {
    return NextResponse.json(
      { error: "show_code and episode_code are required." },
      { status: 400 }
    );
  }

  try {
    const count = getShotCount(showCode, episodeCode);
    return NextResponse.json({ demo: false, count });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't read shots." },
      { status: 500 }
    );
  }
}
