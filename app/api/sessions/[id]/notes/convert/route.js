import ExcelJS from "exceljs";
import JSZip from "jszip";
import { NextResponse } from "next/server";
import { isVercel } from "@/lib/db";
import { parseCsv } from "@/lib/csv";
import { rowsToNoteLines } from "@/lib/notesSheet";

function cellToString(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("");
    }
    if (typeof value.text === "string") return value.text;
    if (value instanceof Date) return value.toISOString();
    return String(value);
  }
  return String(value);
}

// ExcelJS can't parse a worksheet drawing that's a chart (it only handles
// images) and crashes instead of skipping it. We never read charts or
// drawings, so strip them out before handing the file to ExcelJS.
async function stripChartsAndDrawings(buffer) {
  const zip = await JSZip.loadAsync(buffer);

  const drawingPaths = Object.keys(zip.files).filter(
    (name) => /^xl\/drawings\//.test(name) || /^xl\/charts\//.test(name)
  );
  if (drawingPaths.length === 0) return buffer;

  for (const path of drawingPaths) {
    zip.remove(path);
  }

  const worksheetPaths = Object.keys(zip.files).filter((name) =>
    /^xl\/worksheets\/sheet\d+[.]xml$/.test(name)
  );

  for (const sheetPath of worksheetPaths) {
    const sheetFile = zip.file(sheetPath);
    if (!sheetFile) continue;

    const xml = await sheetFile.async("string");
    const stripped = xml.replace(/<drawing\b[^>]*\/>/g, "");
    if (stripped !== xml) zip.file(sheetPath, stripped);

    const relsPath = sheetPath.replace(
      /^xl\/worksheets\/(sheet\d+)[.]xml$/,
      "xl/worksheets/_rels/$1.xml.rels"
    );
    const relsFile = zip.file(relsPath);
    if (!relsFile) continue;

    const relsXml = await relsFile.async("string");
    const strippedRels = relsXml.replace(
      /<Relationship[^>]*Type="[^"]*\/(?:drawing|chart)"[^>]*\/>/g,
      ""
    );
    if (strippedRels !== relsXml) zip.file(relsPath, strippedRels);
  }

  return zip.generateAsync({ type: "nodebuffer" });
}

async function parseXlsx(buffer) {
  const cleaned = await stripChartsAndDrawings(buffer);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(cleaned);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) return { headers: [], rows: [] };

  const colCount = Math.max(worksheet.columnCount, worksheet.getRow(1).cellCount);
  const headerRow = worksheet.getRow(1);
  const headers = [];
  for (let c = 1; c <= colCount; c++) {
    headers.push(cellToString(headerRow.getCell(c).value));
  }

  const rows = [];
  for (let r = 2; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    const values = [];
    for (let c = 1; c <= colCount; c++) {
      values.push(cellToString(row.getCell(c).value));
    }
    rows.push(values);
  }

  return { headers, rows };
}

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
    let headers;
    let rows;

    if (name.endsWith(".csv")) {
      const text = await file.text();
      ({ headers, rows } = parseCsv(text));
    } else {
      const buffer = Buffer.from(await file.arrayBuffer());
      try {
        ({ headers, rows } = await parseXlsx(buffer));
      } catch {
        return NextResponse.json(
          { error: "Couldn't read this file as an .xlsx workbook." },
          { status: 400 }
        );
      }
    }

    if (headers.length === 0) {
      return NextResponse.json({ error: "That file looks empty." }, { status: 400 });
    }

    let lines;
    try {
      lines = rowsToNoteLines(headers, rows);
    } catch (err) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }

    return NextResponse.json({ text: lines.join("\n") });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't read that file." },
      { status: 500 }
    );
  }
}
