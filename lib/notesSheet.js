const SHOT_HEADER_NAMES = new Set(["shot", "shots", "shot code"]);
const NOTE_HEADER_NAMES = new Set(["note", "notes"]);
const TIMECODE_HEADER_NAMES = new Set(["timecode", "time code", "tc"]);

// Any column not recognized here (e.g. "Attachment") is simply never
// included in the generated line — no special-casing needed for it.
export function rowsToNoteLines(headers, rows) {
  const normalized = headers.map((header) => header.trim().toLowerCase());

  const shotIndex = normalized.findIndex((header) => SHOT_HEADER_NAMES.has(header));
  const noteIndex = normalized.findIndex((header) => NOTE_HEADER_NAMES.has(header));
  const timecodeIndex = normalized.findIndex((header) =>
    TIMECODE_HEADER_NAMES.has(header)
  );

  if (noteIndex === -1) {
    throw new Error('Couldn\'t find a "Note" column in this file.');
  }

  const lines = [];

  for (const row of rows) {
    const noteValue = (row[noteIndex] ?? "").toString().trim();
    if (!noteValue) continue;

    const parts = [];

    if (shotIndex !== -1) {
      const shotValue = (row[shotIndex] ?? "").toString().trim();
      if (shotValue) parts.push(`Shot: ${shotValue}`);
    }

    if (timecodeIndex !== -1) {
      const timecodeValue = (row[timecodeIndex] ?? "").toString().trim();
      if (timecodeValue) parts.push(`Timecode: ${timecodeValue}`);
    }

    parts.push(`Note: ${noteValue}`);
    lines.push(parts.join(" | "));
  }

  return lines;
}
