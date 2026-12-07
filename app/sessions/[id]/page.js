import {
  isVercel,
  getReviewSessionById,
  getShotsForEpisode,
  getNotesForSession,
  getFlagsForSession,
} from "@/lib/db";
import NotesWorkspace from "./NotesWorkspace";

// This route reads a specific session by id, so it can never be
// statically prerendered — opt out of Cache Components' prerender attempt.
export const instant = false;

export default async function SessionPage({ params }) {
  if (isVercel) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-4 p-16">
        <h1 className="text-2xl font-semibold">Review Session</h1>
        <p className="max-w-md text-center">Demo mode: no local database</p>
      </div>
    );
  }

  const { id } = await params;
  const session = getReviewSessionById(Number(id));

  if (!session) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-4 p-16">
        <h1 className="text-2xl font-semibold">Review Session</h1>
        <p className="max-w-md text-center">Session not found.</p>
      </div>
    );
  }

  const shots = getShotsForEpisode(session.show_code, session.episode_code);
  const notes = getNotesForSession(session.id);
  const flags = getFlagsForSession(session.id);

  return (
    <NotesWorkspace
      session={session}
      initialShots={shots}
      initialNotes={notes}
      initialFlags={flags}
    />
  );
}
