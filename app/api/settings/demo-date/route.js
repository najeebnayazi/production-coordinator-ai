import { NextResponse } from "next/server";
import { isVercel, setSetting, deleteSetting } from "@/lib/db";
import { getDemoDate, DEMO_DATE_KEY } from "@/lib/today";

export async function GET() {
  if (isVercel) {
    return NextResponse.json({ demoDate: null });
  }
  return NextResponse.json({ demoDate: getDemoDate() });
}

export async function POST(request) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const date = (body.date ?? "").toString().trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "date must be a YYYY-MM-DD string." },
        { status: 400 }
      );
    }

    setSetting(DEMO_DATE_KEY, date);
    return NextResponse.json({ demoDate: date });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't set the demo date." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  deleteSetting(DEMO_DATE_KEY);
  return NextResponse.json({ demoDate: null });
}
