const VALID_FLAG_TYPES = new Set([
  "other_department",
  "repeat",
  "contradicts_earlier_pass",
  "director_vs_client",
  "needs_direction",
  "approval_pending",
]);
const VALID_CONFIDENCES = new Set(["high", "medium", "low"]);

function formatSource(source) {
  return source === "director" ? "Director" : "Client";
}

// Real shot codes ascending, GENERAL last.
function groupNotesByShot(notes) {
  const groups = new Map();

  for (const note of notes) {
    if (!groups.has(note.shot_code)) groups.set(note.shot_code, []);
    groups.get(note.shot_code).push(note);
  }

  const keys = [...groups.keys()].sort((a, b) => {
    if (a === "GENERAL") return 1;
    if (b === "GENERAL") return -1;
    return a.localeCompare(b);
  });

  return keys.map((shotCode) => ({ shotCode, notes: groups.get(shotCode) }));
}

function formatGroupsWithIds(groups) {
  return groups
    .map((group) => {
      const lines = group.notes
        .map((note) => `  - [note ${note.id}] ${formatSource(note.note_source)}: ${note.note_text}`)
        .join("\n");
      return `Shot ${group.shotCode}:\n${lines}`;
    })
    .join("\n");
}

function formatGroupsWithoutIds(groups) {
  return groups
    .map((group) => {
      const lines = group.notes
        .map((note) => `  - ${formatSource(note.note_source)}: ${note.note_text}`)
        .join("\n");
      return `Shot ${group.shotCode}:\n${lines}`;
    })
    .join("\n");
}

// Only the department under review, this pass's confirmed notes, and the
// previous pass's confirmed notes (or a statement that none exists) ever
// go to the AI.
export function buildFlagsUserMessage({ department, currentNotes, previousNotes }) {
  const currentSection =
    currentNotes.length > 0
      ? formatGroupsWithIds(groupNotesByShot(currentNotes))
      : "(no confirmed notes this pass)";

  const previousSection =
    previousNotes === null
      ? "No previous pass session exists for this department."
      : previousNotes.length > 0
      ? formatGroupsWithoutIds(groupNotesByShot(previousNotes))
      : "(the previous pass session had no confirmed notes)";

  return [
    `Department under review: ${department}`,
    "",
    "Previous pass confirmed notes, grouped by shot:",
    previousSection,
    "",
    "Current pass confirmed notes, grouped by shot:",
    currentSection,
  ].join("\n");
}

// Structural check only — is this well-formed enough to process at all.
// Throws on anything that doesn't match the expected shape; callers
// should save nothing when this throws.
export function parseFlagsReply(rawText) {
  let cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  // The model occasionally writes a line or two of reasoning before the
  // JSON despite being told not to — pull out the outermost {...} rather
  // than failing on the prose around it.
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("The AI's reply wasn't valid JSON.");
  }

  if (!parsed || !Array.isArray(parsed.results)) {
    throw new Error('The AI\'s reply was missing a "results" array.');
  }

  for (const entry of parsed.results) {
    if (!entry || typeof entry.note_id !== "number" || !Array.isArray(entry.flags)) {
      throw new Error("The AI's reply had an entry in the wrong format.");
    }
    for (const flag of entry.flags) {
      const typeOk = typeof flag?.flag_type === "string";
      const detailOk = typeof flag?.flag_detail === "string";
      const confidenceOk = typeof flag?.confidence === "string";

      if (!typeOk || !detailOk || !confidenceOk) {
        throw new Error("The AI's reply had a flag in the wrong format.");
      }
    }
  }

  return parsed.results;
}

// Semantic checks: every note id must exist in this session, every
// flag_type must be in the allowed list, and every current-pass note
// should have an entry. Nothing here throws — problems are collected and
// the offending items dropped, never saved silently.
export function reconcileFlagsReply(results, validNoteIds) {
  const validNoteIdSet = new Set(validNoteIds);
  const seenNoteIds = new Set();
  const problems = [];
  const flags = [];

  for (const entry of results) {
    if (!validNoteIdSet.has(entry.note_id)) {
      problems.push(
        `The AI returned flags for note ${entry.note_id}, which isn't in this session — dropped.`
      );
      continue;
    }

    seenNoteIds.add(entry.note_id);
    const seenFlagTypesForNote = new Set();

    for (const flag of entry.flags) {
      if (!VALID_FLAG_TYPES.has(flag.flag_type)) {
        problems.push(
          `Note ${entry.note_id}: unknown flag type "${flag.flag_type}" — dropped.`
        );
        continue;
      }
      if (!VALID_CONFIDENCES.has(flag.confidence)) {
        problems.push(
          `Note ${entry.note_id}: unknown confidence "${flag.confidence}" on a ${flag.flag_type} flag — dropped.`
        );
        continue;
      }
      // At most one flag of each flag_type per note — keep the first,
      // report any further one of the same type as a dropped duplicate.
      if (seenFlagTypesForNote.has(flag.flag_type)) {
        problems.push(
          `Note ${entry.note_id}: duplicate ${flag.flag_type} flag — kept the first, dropped this one.`
        );
        continue;
      }
      seenFlagTypesForNote.add(flag.flag_type);

      flags.push({
        noteId: entry.note_id,
        flagType: flag.flag_type,
        flagDetail: flag.flag_detail,
        confidence: flag.confidence,
      });
    }
  }

  for (const noteId of validNoteIds) {
    if (!seenNoteIds.has(noteId)) {
      problems.push(`The AI's reply had no entry for note ${noteId}.`);
    }
  }

  return { flags, problems };
}
