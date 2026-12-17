// Converts spreadsheet-shaped { headers, rows } into one line of text per
// row, keeping every non-empty cell — never renaming, filtering or
// choosing columns. The AI prompt decides what each column means.
export function columnLetter(index) {
  let n = index + 1; // 1-indexed
  let letters = "";

  while (n > 0) {
    const remainder = (n - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    n = Math.floor((n - 1) / 26);
  }

  return letters;
}

export function rowsToNoteLines(headers, rows) {
  const lines = [];

  for (const row of rows) {
    const isBlankRow = row.every((cell) => (cell ?? "").toString().trim() === "");
    if (isBlankRow) continue;

    const parts = [];

    for (let i = 0; i < row.length; i++) {
      const value = (row[i] ?? "").toString().trim();
      if (!value) continue;

      const header = (headers[i] ?? "").toString().trim();
      const label = header || `Column ${columnLetter(i)}`;
      parts.push(`${label}: ${value}`);
    }

    if (parts.length > 0) {
      lines.push(parts.join(" | "));
    }
  }

  return lines;
}
