import { NextResponse, connection } from "next/server";
import { isVercel, getLatestScheduleImport, getScheduleItemsForImport } from "@/lib/db";

// Reads live schedule data straight from SQLite on every request — without
// connection(), this route takes no per-request input (no params, no
// searchParams), so Cache Components would otherwise bake its first
// response in at build time and never see a later import.
export const instant = false;

export async function GET() {
  await connection();

  if (isVercel) {
    return NextResponse.json({ demo: true, importInfo: null, items: [] });
  }

  const importInfo = getLatestScheduleImport();
  const items = importInfo ? getScheduleItemsForImport(importInfo.id) : [];

  return NextResponse.json({ demo: false, importInfo, items });
}
