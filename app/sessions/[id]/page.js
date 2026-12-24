import {
  isVercel,
  getReviewSessionById,
  getShotsForEpisode,
  getNotesForSession,
  getFlagsForSession,
  getResponsesForSession,
  getFollowupsForSession,
  getSessionsForEpisodeDepartment,
} from "@/lib/db";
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

  return (
    <SessionWorkspace
      session={session}
      initialShots={shots}
      initialNotes={notes}
      initialFlags={flags}
      initialResponses={responses}
      initialFollowups={followups}
      otherPasses={otherPasses}
    />
  );
}
