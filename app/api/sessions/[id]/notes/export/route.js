import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import {
  isVercel,
  getReviewSessionById,
  getShotsForEpisode,
  getNotesForSession,
} from "@/lib/db";

const HEADER_ROW_NUMBER = 3;
const COLUMN_COUNT = 6;

function joinBullets(texts) {
  const nonEmpty = texts.filter((text) => text && text.trim() !== "");

  if (nonEmpty.length === 0) return "";
  if (nonEmpty.length === 1) return nonEmpty[0];

  return nonEmpty.map((text) => `• ${text}`).join("\n");
}

function buildRow(shotLabel, bucketNotes) {
  const directorTexts = bucketNotes
    .filter((note) => note.note_source === "director")
    .map((note) => note.note_text);
  const clientTexts = bucketNotes
    .filter((note) => note.note_source === "client")
    .map((note) => note.note_text);
  const responseTexts = bucketNotes.map((note) => note.response).filter(Boolean);

  return [
    shotLabel,
    joinBullets(directorTexts),
    joinBullets(clientTexts),
    "",
    "",
    joinBullets(responseTexts),
  ];
}

export async function GET(request, { params }) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const { id } = await params;
    const session = getReviewSessionById(Number(id));

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const shots = getShotsForEpisode(session.show_code, session.episode_code);
    const notes = getNotesForSession(session.id);

    const generalNotes = notes.filter((note) => note.shot_code === "GENERAL");
    const unmatchedNotes = notes.filter((note) => note.shot_code === null);

    const notesByShot = new Map(shots.map((shotCode) => [shotCode, []]));
    for (const note of notes) {
      if (note.shot_code && notesByShot.has(note.shot_code)) {
        notesByShot.get(note.shot_code).push(note);
      }
    }

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Notes");

    sheet.addRow(["Show", "Episode", "Department", "Pass", "Downloaded"]);
    sheet.addRow([
      session.show_code,
      session.episode_code,
      session.department,
      session.pass_number,
      new Date().toISOString().slice(0, 10),
    ]);

    const headerRow = sheet.addRow([
      "Shot code",
      "Director note",
      "Client note",
      "Drawover",
      "AI flags",
      "Response",
    ]);
    headerRow.font = { bold: true };

    sheet.addRow(buildRow("General notes", generalNotes));

    for (const shotCode of shots) {
      sheet.addRow(buildRow(shotCode, notesByShot.get(shotCode)));
    }

    if (unmatchedNotes.length > 0) {
      sheet.addRow(buildRow("Unmatched", unmatchedNotes));
    }

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber <= HEADER_ROW_NUMBER) return;
      for (let colIndex = 1; colIndex <= COLUMN_COUNT; colIndex++) {
        row.getCell(colIndex).alignment = { wrapText: true, vertical: "top" };
      }
    });

    sheet.columns = [
      { width: 16 },
      { width: 40 },
      { width: 40 },
      { width: 30 },
      { width: 20 },
      { width: 30 },
    ];

    sheet.views = [{ state: "frozen", ySplit: HEADER_ROW_NUMBER }];

    const buffer = await workbook.xlsx.writeBuffer();

    const filename = `${session.show_code}_${session.episode_code}_${session.department}_pass${session.pass_number}_notes.xlsx`;

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't build that file." },
      { status: 500 }
    );
  }
}
