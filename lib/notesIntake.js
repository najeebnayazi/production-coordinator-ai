const VALID_CONFIDENCES = new Set(["high", "medium", "low"]);

// Only the session details, source, shot list, and notes text ever go to the AI.
export function buildUserMessage({
  showCode,
  episodeCode,
  department,
  passNumber,
  source,
  shotCodes,
  notesText,
}) {
  const shotList = shotCodes.length > 0 ? shotCodes.join("\n") : "(no shots loaded)";

  return [
    `Show: ${showCode}`,
    `Episode: ${episodeCode}`,
    `Department: ${department}`,
    `Pass: ${passNumber}`,
    `Notes from: ${source}`,
    "",
    "Shot list:",
    shotList,
    "",
    "Notes:",
    notesText,
  ].join("\n");
}

// Throws on anything that doesn't match the expected shape. Callers should
// save nothing when this throws.
export function parseAiReply(rawText) {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("The AI's reply wasn't valid JSON.");
  }

  if (!parsed || !Array.isArray(parsed.notes)) {
    throw new Error('The AI\'s reply was missing a "notes" array.');
  }

  for (const item of parsed.notes) {
    const shotCodeOk = typeof item?.shot_code === "string" || item?.shot_code === null;
    const noteTextOk = typeof item?.note_text === "string";
    const confidenceOk = VALID_CONFIDENCES.has(item?.match_confidence);
    const reasonOk = typeof item?.match_reason === "string";

    if (!shotCodeOk || !noteTextOk || !confidenceOk || !reasonOk) {
      throw new Error("The AI's reply had an item in the wrong format.");
    }
  }

  return parsed.notes;
}

// Plain-code backstop: if the AI names a shot that isn't actually in this
// episode's shot list, don't trust it — save it as unmatched instead.
export function reconcileShotCode(item, validShotCodes) {
  const { shot_code, note_text, match_confidence, match_reason } = item;

  if (shot_code === null || shot_code === "GENERAL") {
    return {
      shotCode: shot_code,
      noteText: note_text,
      matchConfidence: match_confidence,
      matchReason: match_reason,
    };
  }

  if (!validShotCodes.has(shot_code)) {
    return {
      shotCode: null,
      noteText: note_text,
      matchConfidence: "low",
      matchReason: `AI suggested ${shot_code}, not in the Flow shot list`,
    };
  }

  return {
    shotCode: shot_code,
    noteText: note_text,
    matchConfidence: match_confidence,
    matchReason: match_reason,
  };
}
