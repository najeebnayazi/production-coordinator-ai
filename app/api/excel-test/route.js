import ExcelJS from "exceljs";
import { NextResponse } from "next/server";

const SHEET_NAME = "Notes template";

const EXPECTED_PASS_HEADERS = ["1st pass", "2nd pass", "3rd pass"];
const PASS_RANGES = [
  { range: "A3:F3", startCol: 1 },
  { range: "G3:L3", startCol: 7 },
  { range: "M3:R3", startCol: 13 },
];

const EXPECTED_COLUMN_HEADERS = [
  "Shot code",
  "Director note",
  "Client note",
  "Drawover",
  "AI flags",
  "Response / actionable note",
];

// Sample row for row 5, 1st pass columns (A:F). `undefined` entries are left blank.
const SAMPLE_ROW = [
  "PWK_101_sh080",
  undefined,
  "Tilly's arm goes through Bram's back during the hug.",
  "PWK_101_sh080_v001_client_drawover.jpg",
  undefined,
  undefined,
];

export async function POST(request) {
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

    const buffer = Buffer.from(await file.arrayBuffer());

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer);
    } catch {
      return NextResponse.json(
        { error: "Couldn't read this file as an .xlsx workbook." },
        { status: 400 }
      );
    }

    const sheet = workbook.getWorksheet(SHEET_NAME);
    if (!sheet) {
      return NextResponse.json(
        { error: `Couldn't find a tab called "${SHEET_NAME}".` },
        { status: 400 }
      );
    }

    const showName = sheet.getCell("A1").value;
    const episode = sheet.getCell("A2").value;

    if (!showName || !episode) {
      return NextResponse.json(
        { error: "Show name (A1) or episode (A2) was empty." },
        { status: 400 }
      );
    }

    const mergedRanges = new Set(sheet.model.merges ?? []);
    const passHeaders = [];

    for (let i = 0; i < PASS_RANGES.length; i++) {
      const { range, startCol } = PASS_RANGES[i];
      const expected = EXPECTED_PASS_HEADERS[i];

      if (!mergedRanges.has(range)) {
        return NextResponse.json(
          { error: `Expected merged cells ${range} for "${expected}", but that merge wasn't found.` },
          { status: 400 }
        );
      }

      const value = sheet.getRow(3).getCell(startCol).value;
      if (value !== expected) {
        return NextResponse.json(
          { error: `Expected "${expected}" in ${range}, found "${value ?? "(empty)"}".` },
          { status: 400 }
        );
      }

      passHeaders.push(value);
    }

    const columnHeaders = [];
    for (let pass = 0; pass < 3; pass++) {
      for (let col = 0; col < 6; col++) {
        const colIndex = pass * 6 + col + 1;
        const expected = EXPECTED_COLUMN_HEADERS[col];
        const value = sheet.getRow(4).getCell(colIndex).value;

        if (value !== expected) {
          return NextResponse.json(
            {
              error: `Expected column header "${expected}" at row 4, column ${colIndex}, found "${value ?? "(empty)"}".`,
            },
            { status: 400 }
          );
        }

        columnHeaders.push(value);
      }
    }

    const row5 = sheet.getRow(5);
    SAMPLE_ROW.forEach((value, i) => {
      if (value !== undefined) {
        row5.getCell(i + 1).value = value;
      }
    });
    row5.commit();

    const outBuffer = await workbook.xlsx.writeBuffer();
    const fileBase64 = Buffer.from(outBuffer).toString("base64");

    return NextResponse.json({
      showName,
      episode,
      passHeaders,
      columnHeaders,
      fileBase64,
      fileName: "pondwick-seed-data-updated.xlsx",
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Unexpected error while processing the file." },
      { status: 500 }
    );
  }
}
