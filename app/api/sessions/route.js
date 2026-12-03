import { NextResponse } from "next/server";
import { isVercel, findOrCreateReviewSession } from "@/lib/db";

const ALLOWED_DEPARTMENTS = new Set([
  "Storyboard",
  "Layout",
  "Animation",
  "Lighting",
]);

export async function POST(request) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const showCode = body.show_code?.toString().trim();
    const episodeCode = body.episode_code?.toString().trim();
    const department = body.department?.toString().trim();
    const passNumber = Number(body.pass_number);

    if (!showCode || !episodeCode || !department) {
      return NextResponse.json(
        { error: "show_code, episode_code, and department are required." },
        { status: 400 }
      );
    }
    if (!ALLOWED_DEPARTMENTS.has(department)) {
      return NextResponse.json(
        { error: `department must be one of: ${[...ALLOWED_DEPARTMENTS].join(", ")}.` },
        { status: 400 }
      );
    }
    if (!Number.isInteger(passNumber) || passNumber < 1) {
      return NextResponse.json(
        { error: "pass_number must be a whole number of 1 or more." },
        { status: 400 }
      );
    }

    const { id, created } = findOrCreateReviewSession({
      showCode,
      episodeCode,
      department,
      passNumber,
    });

    return NextResponse.json({ id, created });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't create the review session." },
      { status: 500 }
    );
  }
}
