// Pure "review status" for a session's notes pass — no DB access. Status
// is derived from its notes, shot responses, and the explicit
// reviewed_at flag: "pending" once any note exists, "reviewed" once any
// note's shot has a response OR reviewed_at is set, null when there are
// no notes at all yet (nothing to review).
export function computeReviewStatus(notes, responses, reviewedAt) {
  if (notes.length === 0) return null;
  if (reviewedAt) return "reviewed";

  const respondedShots = new Set(responses.map((response) => response.shot_code));
  const anyResponded = notes.some((note) => note.shot_code && respondedShots.has(note.shot_code));

  return anyResponded ? "reviewed" : "pending";
}
