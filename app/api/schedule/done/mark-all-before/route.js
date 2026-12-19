import { NextResponse } from "next/server";
import {
  isVercel,
  getLatestScheduleImport,
  getScheduleItemsForImport,
  getScheduleDoneMap,
  bulkMarkScheduleDone,
} from "@/lib/db";
import { getTodayDateString } from "@/lib/today";
import { buildDoneSet, isItemDone } from "@/lib/scheduleStatus";

// Marks every deadline due before today (and not already done) as done, in
// one transaction. getToday() is the only source of "today" here, so this
// respects a demo date the same way the dashboard does.
export async function POST() {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const importInfo = getLatestScheduleImport();
    if (!importInfo) {
      return NextResponse.json({ error: "No schedule has been imported yet." }, { status: 400 });
    }

    const items = getScheduleItemsForImport(importInfo.id);
    const doneRows = getScheduleDoneMap();
    const doneSet = buildDoneSet(doneRows);
    const todayStr = getTodayDateString();

    const toMark = items.filter(
      (item) => item.due_date < todayStr && !isItemDone(doneSet, item)
    );

    bulkMarkScheduleDone(toMark);

    return NextResponse.json({ markedCount: toMark.length, done: getScheduleDoneMap() });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't mark those deadlines done." },
      { status: 500 }
    );
  }
}
