import { isVercel, getReviewSessionById } from "@/lib/db";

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

  return (
    <div className="flex flex-col flex-1 items-center justify-center gap-4 p-16">
      <h1 className="text-2xl font-semibold">Review Session #{session.id}</h1>
      <div className="flex flex-col gap-1 text-center">
        <p>Show: {session.show_code}</p>
        <p>Episode: {session.episode_code}</p>
        <p>Department: {session.department}</p>
        <p>Pass: {session.pass_number}</p>
        <p>Created: {session.created_at}</p>
      </div>
      <p className="text-sm text-black/60 dark:text-white/60">
        Notes for this session will go here.
      </p>
    </div>
  );
}
