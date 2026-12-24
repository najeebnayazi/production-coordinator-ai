import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import {
  isVercel,
  getReviewSessionById,
  getShotsForEpisode,
  getNotesForSession,
  getFlagsForSession,
  getResponsesForSession,
} from "@/lib/db";

const HEADER_ROW_NUMBER = 3;

const FLAG_LABELS = {
  other_department: "Other department",
  repeat: "Repeat",
  contradicts_earlier_pass: "Contradicts last pass",
  director_vs_client: "Director vs client",
  needs_direction: "Needs direction",
  approval_pending: "Approval pending",
};

function flagLine(flag) {
  const base = FLAG_LABELS[flag.flag_type] ?? flag.flag_type;
  const department =
    flag.flag_type === "other_department"
      ? flag.flag_detail.match(/Needs ([^:]+):/)?.[1]
      : undefined;
  const label = department ? `${base} · ${department}` : base;

  return `${label}: ${flag.flag_detail}`;
}

// One line per flag on this shot's notes — a director_vs_client pair (the
// same issue flagged on both the director and client note) is shown once.
function buildFlagLines(bucketNotes, flags) {
  const noteIds = new Set(bucketNotes.map((note) => note.id));
  const relevant = flags.filter((flag) => noteIds.has(flag.note_id));
  const consumed = new Set();
  const lines = [];

  for (const flag of relevant) {
    if (consumed.has(flag.id)) continue;

    if (flag.flag_type === "director_vs_client") {
      const partner = relevant.find(
        (other) =>
          other.id !== flag.id &&
          !consumed.has(other.id) &&
          other.flag_type === "director_vs_client"
      );
      if (partner) consumed.add(partner.id);
    }

    consumed.add(flag.id);
    lines.push(flagLine(flag));
  }

  return lines;
}

function joinBullets(texts) {
  const nonEmpty = texts.filter((text) => text && text.trim() !== "");

  if (nonEmpty.length === 0) return "";
  if (nonEmpty.length === 1) return nonEmpty[0];

  return nonEmpty.map((text) => `• ${text}`).join("\n");
}

function buildRow(shotLabel, bucketNotes, flags, responseText, includeFlags) {
  const directorTexts = bucketNotes
    .filter((note) => note.note_source === "director")
    .map((note) => note.note_text);
  const clientTexts = bucketNotes
    .filter((note) => note.note_source === "client")
    .map((note) => note.note_text);

  const row = [shotLabel, joinBullets(directorTexts), joinBullets(clientTexts)];

  if (includeFlags) {
    row.push(buildFlagLines(bucketNotes, flags).join("\n"));
  }

  row.push(responseText ?? "");

  return row;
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

    const { searchParams } = new URL(request.url);
    const includeFlags = searchParams.get("flags") === "1";

    const shots = getShotsForEpisode(session.show_code, session.episode_code);
    const notes = getNotesForSession(session.id);
    const flags = includeFlags ? getFlagsForSession(session.id) : [];
    const responses = getResponsesForSession(session.id);
    const responseByShot = new Map(
      responses.map((response) => [response.shot_code, response.response_text])
    );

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

    sheet.addRow(["Show", "Episode", "Department", "Milestone", "Downloaded"]);
    sheet.addRow([
      session.show_code,
      session.episode_code,
      session.department,
      session.milestone,
      new Date().toISOString().slice(0, 10),
    ]);

    const headers = ["Shot code", "Director note", "Client note"];
    if (includeFlags) headers.push("AI flags");
    headers.push("Response");

    const headerRow = sheet.addRow(headers);
    headerRow.font = { bold: true };

    sheet.addRow(
      buildRow(
        "General notes",
        generalNotes,
        flags,
        responseByShot.get("GENERAL"),
        includeFlags
      )
    );

    for (const shotCode of shots) {
      sheet.addRow(
        buildRow(
          shotCode,
          notesByShot.get(shotCode),
          flags,
          responseByShot.get(shotCode),
          includeFlags
        )
      );
    }

    if (unmatchedNotes.length > 0) {
      sheet.addRow(buildRow("Unmatched", unmatchedNotes, flags, undefined, includeFlags));
    }

    const columnCount = headers.length;

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber <= HEADER_ROW_NUMBER) return;
      for (let colIndex = 1; colIndex <= columnCount; colIndex++) {
        row.getCell(colIndex).alignment = { wrapText: true, vertical: "top" };
      }
    });

    sheet.columns = includeFlags
      ? [{ width: 16 }, { width: 40 }, { width: 40 }, { width: 30 }, { width: 30 }]
      : [{ width: 16 }, { width: 40 }, { width: 40 }, { width: 30 }];

    sheet.views = [{ state: "frozen", ySplit: HEADER_ROW_NUMBER }];

    const buffer = await workbook.xlsx.writeBuffer();

    const milestoneSlug = session.milestone.replace(/\s+/g, "");
    const filename = `${session.show_code}_${session.episode_code}_${session.department}_${milestoneSlug}_notes.xlsx`;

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
