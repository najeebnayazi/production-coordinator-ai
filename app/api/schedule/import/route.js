import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import {
  isVercel,
  insertScheduleImport,
  getLatestScheduleImport,
  getScheduleItemsForImport,
  getScheduleChangesForImport,
  getScheduleDoneMap,
  bulkMarkScheduleDone,
} from "@/lib/db";
import { stripChartsAndDrawings } from "@/lib/xlsxSanitize";
import { parseMasterSchedule } from "@/lib/scheduleSheet";
import { diffScheduleItems } from "@/lib/scheduleChanges";
import { mondayOf, toDateString } from "@/lib/scheduleGrid";
import { getToday } from "@/lib/today";

const SHEET_NAME = "Master Schedule";

// Parses the whole workbook and only saves if the entire sheet is valid —
// never a partial import. Nothing is sent anywhere else; this is plain
// parsing code, no AI involved.
export async function POST(request) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    let formData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }

    const file = formData.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }

    const name = (file.name ?? "").toLowerCase();
    if (!name.endsWith(".xlsx")) {
      return NextResponse.json(
        { error: "Upload the master schedule as an .xlsx file." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    let workbook;
    try {
      const cleaned = await stripChartsAndDrawings(buffer);
      workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(cleaned);
    } catch {
      return NextResponse.json(
        { error: "Couldn't read this file as an .xlsx workbook." },
        { status: 400 }
      );
    }

    const worksheet = workbook.getWorksheet(SHEET_NAME);
    if (!worksheet) {
      return NextResponse.json(
        { error: `Could not find a sheet tab named "${SHEET_NAME}" in this file.` },
        { status: 400 }
      );
    }

    let items;
    try {
      items = parseMasterSchedule(worksheet);
    } catch (err) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }

    // The current latest import, read before inserting the new one, is the
    // "previous" version to diff against. A first-ever import has nothing
    // to compare with, so it creates no changes.
    const previousImport = getLatestScheduleImport();
    const previousItems = previousImport
      ? getScheduleItemsForImport(previousImport.id)
      : [];
    // getScheduleItemsForImport() returns DB rows shaped with due_date
    // (snake_case); parseMasterSchedule() returns dueDate (camelCase) —
    // normalize the new items to the same shape before diffing.
    const newItemsForDiff = items.map((item) => ({ ...item, due_date: item.dueDate }));
    const changes = previousImport ? diffScheduleItems(previousItems, newItemsForDiff) : [];

    const importId = insertScheduleImport(file.name, items, changes);
    const importInfo = getLatestScheduleImport();

    // First import ever: auto-mark everything before Monday of the current
    // week as done, so the dashboard doesn't open flooded with historical
    // backlog. Updates (every later import) never auto-mark anything.
    let autoMarkedCount = 0;
    if (!previousImport) {
      const mondayStr = toDateString(mondayOf(getToday()));
      const toAutoMark = items
        .filter((item) => item.dueDate < mondayStr)
        .map((item) => ({
          episode: item.episode,
          department: item.department,
          milestone: item.milestone,
          type: item.type,
        }));
      if (toAutoMark.length > 0) {
        bulkMarkScheduleDone(toAutoMark);
        autoMarkedCount = toAutoMark.length;
      }
    }

    return NextResponse.json({
      importInfo,
      items: getScheduleItemsForImport(importId),
      changes: getScheduleChangesForImport(importId),
      hadPreviousImport: previousImport !== null,
      autoMarkedCount,
      done: getScheduleDoneMap(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't import this schedule." },
      { status: 500 }
    );
  }
}
