import { SHOW_CODE, DEPARTMENTS } from "@/lib/constants";
import { columnLetter } from "@/lib/notesSheet";

const NOTES_DUE_SUFFIX = " – notes due"; // en dash, not a hyphen

const MONTH_NAMES = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function cellText(cell) {
  const value = cell.value;
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
    }
    if (typeof value.text === "string") return value.text.trim();
    if (value instanceof Date) return value.toISOString();
    return String(value).trim();
  }
  return String(value).trim();
}

function ref(row, col) {
  return `${columnLetter(col - 1)}${row}`;
}

// Scans down column A/B for the row with "Department" / "Milestone" —
// the sheet layout spec says to find it by content, not a fixed row number.
function findHeaderRow(worksheet) {
  for (let r = 1; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    if (cellText(row.getCell(1)) === "Department" && cellText(row.getCell(2)) === "Milestone") {
      return r;
    }
  }

  throw new Error(
    'Could not find the header row — a row with "Department" in column A and "Milestone" in column B.'
  );
}

function parseMonthLabel(label, row, col) {
  const match = /^([A-Za-z]+)\s+(\d{4})$/.exec(label);
  if (!match) {
    throw new Error(
      `${ref(row, col)}: couldn't read "${label}" as a month label. Expected something like "December 2026".`
    );
  }

  const monthIndex = MONTH_NAMES.indexOf(match[1].toLowerCase());
  if (monthIndex === -1) {
    throw new Error(`${ref(row, col)}: "${match[1]}" isn't a month name.`);
  }

  return { year: Number(match[2]), month: monthIndex + 1 };
}

// Builds a column -> "YYYY-MM-DD" map by combining the month-label row
// (merged cells, so the value only appears in the month's first column —
// carried forward here) with the day-number row beneath it. The weekday
// row below that is read nowhere; it's ignored per the spec.
function buildDateColumns(worksheet, headerRowNum) {
  const monthRow = worksheet.getRow(headerRowNum);
  const dayRow = worksheet.getRow(headerRowNum + 1);

  const colCount = Math.max(monthRow.cellCount, dayRow.cellCount, worksheet.columnCount);

  const dateByColumn = new Map();
  let currentMonth = null;

  for (let c = 3; c <= colCount; c++) {
    const monthLabel = cellText(monthRow.getCell(c));
    if (monthLabel) {
      currentMonth = parseMonthLabel(monthLabel, headerRowNum, c);
    }

    const dayText = cellText(dayRow.getCell(c));
    if (!dayText) continue;

    const day = Number(dayText);
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      throw new Error(
        `${ref(headerRowNum + 1, c)}: expected a day number (1-31), found "${dayText}".`
      );
    }

    if (!currentMonth) {
      throw new Error(`${ref(headerRowNum + 1, c)}: has a day number but no month label above it.`);
    }

    const dateStr = `${currentMonth.year}-${String(currentMonth.month).padStart(2, "0")}-${String(
      day
    ).padStart(2, "0")}`;
    dateByColumn.set(c, dateStr);
  }

  return dateByColumn;
}

function parseEpisodeNumbers(cellValue, row, col) {
  const parts = cellValue
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  return parts.map((part) => {
    if (!/^\d+$/.test(part)) {
      throw new Error(`${ref(row, col)}: couldn't read "${cellValue}" as an episode number.`);
    }
    return `${SHOW_CODE}_${part}`;
  });
}

// Parses the "Master Schedule" worksheet into a flat list of
// { episode, department, milestone, type, dueDate, sortOrder } items —
// sortOrder is the sheet row number, so the grid can show rows in sheet
// order (Outline, Pass 1, Final, ... with each notes row right under its
// delivery row). Throws a specific, row/cell-referenced error on anything
// unexpected — the caller is expected to save nothing at all if this throws.
export function parseMasterSchedule(worksheet) {
  const headerRowNum = findHeaderRow(worksheet);
  const dateByColumn = buildDateColumns(worksheet, headerRowNum);

  if (dateByColumn.size === 0) {
    throw new Error("No date columns were found after the header row.");
  }

  const maxDateColumn = Math.max(...dateByColumn.keys());
  const items = [];
  const firstDataRow = headerRowNum + 3;

  for (let r = firstDataRow; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    const colA = cellText(row.getCell(1));
    const colB = cellText(row.getCell(2));

    if (!colA && !colB) continue; // blank row

    const isDepartmentHeader = colA && colA === colA.toUpperCase() && !colB;
    if (isDepartmentHeader) continue;

    if (!colA || !colB) {
      throw new Error(
        `Row ${r}: expected a department in column A and a milestone in column B, found "${colA}" / "${colB}".`
      );
    }

    const department = colA;
    if (!DEPARTMENTS.includes(department)) {
      throw new Error(
        `Row ${r}: unknown department "${department}". Add it to DEPARTMENTS in lib/constants.js, or fix the sheet.`
      );
    }

    let milestone = colB;
    let type = "delivery";
    if (milestone.endsWith(NOTES_DUE_SUFFIX)) {
      milestone = milestone.slice(0, -NOTES_DUE_SUFFIX.length).trim();
      type = "notes";
    }

    // A deadline must have exactly one date — the same episode can't appear
    // twice in one milestone row, even under different dates.
    const episodeDatesInRow = new Map();

    for (let c = 3; c <= maxDateColumn; c++) {
      const cellValue = cellText(row.getCell(c));

      if (!dateByColumn.has(c)) {
        if (cellValue) {
          throw new Error(`${ref(r, c)}: has a value ("${cellValue}") in a column with no date.`);
        }
        continue;
      }

      if (!cellValue) continue;

      const dueDate = dateByColumn.get(c);
      for (const episode of parseEpisodeNumbers(cellValue, r, c)) {
        const seenDate = episodeDatesInRow.get(episode);
        if (seenDate) {
          throw new Error(
            `Row ${r}: ${episode} appears twice in ${department} ${milestone} — ${seenDate} and ${dueDate}. A deadline must have exactly one date.`
          );
        }
        episodeDatesInRow.set(episode, dueDate);
        items.push({ episode, department, milestone, type, dueDate, sortOrder: r });
      }
    }
  }

  if (items.length === 0) {
    throw new Error("No deadlines were found in this sheet.");
  }

  return items;
}
