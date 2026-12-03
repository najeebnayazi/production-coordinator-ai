import { NextResponse } from "next/server";
import { isVercel, getExistingShotCodes, insertShot } from "@/lib/db";
import { parseCsv } from "@/lib/csv";

const SHOT_HEADER_NAMES = new Set(["shot", "shots", "shot code"]);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A row that doesn't match the expected episode might still be a
// well-formed shot code for a *different* episode — e.g. the file
// was exported for the wrong episode. Detect that so we can say so.
const OTHER_EPISODE_PATTERN = /^PWK_([^_]+)_sh\d{3}$/i;

function describeMismatch(raw, episodeCode) {
  const match = OTHER_EPISODE_PATTERN.exec(raw);

  if (match && match[1].toLowerCase() !== episodeCode.toLowerCase()) {
    const detectedEpisode = match[1];
    return {
      reason: `looks like it's for episode ${detectedEpisode}, not episode ${episodeCode}`,
      detectedEpisode,
    };
  }

  return {
    reason: "doesn't match the expected shot code format",
    detectedEpisode: null,
  };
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
    const showCode = formData.get("show_code")?.toString().trim();
    const episodeCode = formData.get("episode_code")?.toString().trim();

    if (!file || typeof file.text !== "function") {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }
    if (!showCode || !episodeCode) {
      return NextResponse.json(
        { error: "show_code and episode_code are required." },
        { status: 400 }
      );
    }

    const text = await file.text();
    const { headers, rows } = parseCsv(text);

    if (headers.length === 0) {
      return NextResponse.json({ error: "That CSV looks empty." }, { status: 400 });
    }

    const shotColumnIndex = headers.findIndex((header) =>
      SHOT_HEADER_NAMES.has(header.trim().toLowerCase())
    );

    if (shotColumnIndex === -1) {
      return NextResponse.json(
        {
          error:
            'Couldn\'t find a "Shot", "Shots", or "Shot Code" column in this CSV.',
        },
        { status: 400 }
      );
    }

    const shotPattern = new RegExp(
      `^PWK_${escapeRegExp(episodeCode)}_sh(\\d{3})$`,
      "i"
    );

    const existingShotCodes = getExistingShotCodes(showCode, episodeCode);

    let newCount = 0;
    let alreadyThereCount = 0;
    const notSaved = [];

    for (const row of rows) {
      const raw = (row[shotColumnIndex] ?? "").trim();

      if (raw === "") {
        notSaved.push({ value: "", reason: "blank" });
        continue;
      }

      const match = shotPattern.exec(raw);
      if (!match) {
        notSaved.push({ value: raw, ...describeMismatch(raw, episodeCode) });
        continue;
      }

      const normalized = `PWK_${episodeCode}_sh${match[1]}`;

      if (existingShotCodes.has(normalized)) {
        alreadyThereCount++;
        continue;
      }

      insertShot(showCode, episodeCode, normalized);
      existingShotCodes.add(normalized);
      newCount++;
    }

    const nonBlankNotSaved = notSaved.filter((row) => row.reason !== "blank");
    const shotsFound = newCount + alreadyThereCount + nonBlankNotSaved.length;

    // If every not-saved row points at the same other episode, this file
    // was very likely exported for the wrong episode entirely.
    let episodeMismatch = null;
    const detectedEpisodes = new Set(
      nonBlankNotSaved.map((row) => row.detectedEpisode).filter(Boolean)
    );
    if (
      detectedEpisodes.size === 1 &&
      nonBlankNotSaved.every((row) => row.detectedEpisode)
    ) {
      episodeMismatch = {
        detectedEpisode: [...detectedEpisodes][0],
        expectedEpisode: episodeCode,
      };
    }

    return NextResponse.json({
      shotsFound,
      newCount,
      alreadyThereCount,
      notSaved,
      episodeMismatch,
      totalShotsNow: existingShotCodes.size,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't import that CSV." },
      { status: 500 }
    );
  }
}
