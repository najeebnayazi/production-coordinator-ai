import { DEPARTMENTS, OTHER_DEPARTMENTS } from "@/lib/constants";

export const ALLOWED_FOLLOWUP_OWNERS = [
  "Director",
  "Client",
  "Production",
  ...DEPARTMENTS,
  ...OTHER_DEPARTMENTS,
];

const VALID_CONFIDENCES = new Set(["high", "medium"]);

function formatSource(source) {
  return source === "director" ? "Director" : "Client";
}

// Real shot codes ascending, GENERAL last — same ordering flagsIntake.js
// uses, for the same reason (a stable, readable order for the AI).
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

// Only the department/milestone under review, this pass's confirmed
// notes, and each note's response (by shot) ever go to the AI.
export function buildFollowupsUserMessage({ department, milestone, notes, responses }) {
  const responseByShot = new Map(responses.map((response) => [response.shot_code, response.response_text]));
  const groups = groupNotesByShot(notes);

  const notesSection =
    groups.length > 0
      ? groups
          .map((group) => {
            const responseText = responseByShot.get(group.shotCode);
            const lines = group.notes
              .map((note) => {
                const response = responseText ? responseText : "(no response yet)";
                return `  - [note ${note.id}] ${formatSource(note.note_source)}: ${note.note_text}\n    Response: ${response}`;
              })
              .join("\n");
            return `Shot ${group.shotCode}:\n${lines}`;
          })
          .join("\n")
      : "(no confirmed notes this pass)";

  return [
    `Department under review: ${department}`,
    `Milestone: ${milestone}`,
    "",
    "This pass's confirmed notes, grouped by shot, each with its response:",
    notesSection,
  ].join("\n");
}

// Structural check only — is this well-formed enough to process at all.
// Throws on anything that doesn't match the expected shape; callers
// should save nothing when this throws.
export function parseFollowupsReply(rawText) {
  let cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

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

  if (!parsed || !Array.isArray(parsed.followups)) {
    throw new Error('The AI\'s reply was missing a "followups" array.');
  }

  for (const entry of parsed.followups) {
    const ok =
      entry &&
      typeof entry.owner === "string" &&
      typeof entry.action === "string" &&
      Array.isArray(entry.shots) &&
      entry.shots.every((shot) => typeof shot === "string") &&
      Array.isArray(entry.note_ids) &&
      entry.note_ids.every((id) => typeof id === "number") &&
      typeof entry.reason === "string" &&
      typeof entry.confidence === "string";

    if (!ok) {
      throw new Error("The AI's reply had a follow-up in the wrong format.");
    }
  }

  return parsed.followups;
}

// Semantic checks: every note id and shot must exist in this session,
// and owner must be an allowed one. Nothing here throws — problems are
// collected and the offending follow-up dropped, never saved silently.
export function reconcileFollowupsReply(followups, validNoteIds, validShots) {
  const validNoteIdSet = new Set(validNoteIds);
  const validShotSet = new Set(validShots);
  const ownerSet = new Set(ALLOWED_FOLLOWUP_OWNERS);
  const problems = [];
  const kept = [];

  followups.forEach((entry, index) => {
    const label = `Follow-up ${index + 1} (${entry.owner || "unknown owner"})`;

    if (!ownerSet.has(entry.owner)) {
      problems.push(`${label}: unknown owner "${entry.owner}" — dropped.`);
      return;
    }
    if (!VALID_CONFIDENCES.has(entry.confidence)) {
      problems.push(`${label}: unknown confidence "${entry.confidence}" — dropped.`);
      return;
    }
    if (entry.note_ids.length === 0) {
      problems.push(`${label}: no note_ids given — dropped.`);
      return;
    }

    const unknownNoteIds = entry.note_ids.filter((id) => !validNoteIdSet.has(id));
    if (unknownNoteIds.length > 0) {
      problems.push(`${label}: note id(s) ${unknownNoteIds.join(", ")} aren't in this session — dropped.`);
      return;
    }

    const unknownShots = entry.shots.filter((shot) => !validShotSet.has(shot));
    if (unknownShots.length > 0) {
      problems.push(`${label}: shot(s) ${unknownShots.join(", ")} aren't in this session — dropped.`);
      return;
    }

    kept.push({
      owner: entry.owner,
      action: entry.action,
      shots: entry.shots,
      noteIds: entry.note_ids,
      reason: entry.reason,
      confidence: entry.confidence,
    });
  });

  return { followups: kept, problems };
}
