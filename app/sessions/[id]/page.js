import {
  isVercel,
  getReviewSessionById,
  getShotsForEpisode,
  getNotesForSession,
  getFlagsForSession,
  getResponsesForSession,
  getFollowupsForSession,
  getSessionsForEpisodeDepartment,
  getMeetingsMap,
} from "@/lib/db";
import { meetingKey } from "@/lib/notesReviewCall";
import SessionWorkspace from "./SessionWorkspace";

// This route reads a specific session by id, so it can never be
// statically prerendered — opt out of Cache Components' prerender attempt.
export const instant = false;

export default async function SessionPage({ params }) {
  if (isVercel) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-4 p-16">
        <h1 className="text-2xl font-semibold text-text-primary">Review Session</h1>
        <p className="max-w-md text-center text-text-secondary">
          Demo mode: no local database
        </p>
      </div>
    );
  }

  const { id } = await params;
  const session = getReviewSessionById(Number(id));

  if (!session) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-4 p-16">
        <h1 className="text-2xl font-semibold text-text-primary">Review Session</h1>
        <p className="max-w-md text-center text-text-secondary">Session not found.</p>
      </div>
    );
  }

  const shots = getShotsForEpisode(session.show_code, session.episode_code);
  const notes = getNotesForSession(session.id);
  const flags = getFlagsForSession(session.id);
  const responses = getResponsesForSession(session.id);
  const followups = getFollowupsForSession(session.id);
  const otherPasses = getSessionsForEpisodeDepartment(
    session.show_code,
    session.episode_code,
    session.department
  );

  // The notes-review call booked for this exact pass, if any — the
  // review-progress card's "Reviewed" step shows its time alongside the
  // response count when one exists.
  const meeting =
    getMeetingsMap().find(
      (row) =>
        meetingKey(row) ===
        meetingKey({
          type: "notes_review",
          episode: `${session.show_code}_${session.episode_code}`,
          department: session.department,
          milestone: session.milestone,
        })
    ) ?? null;

  return (
    <SessionWorkspace
      session={session}
      initialShots={shots}
      initialNotes={notes}
      initialFlags={flags}
      initialResponses={responses}
      initialFollowups={followups}
      otherPasses={otherPasses}
      meeting={meeting}
    />
  );
}
