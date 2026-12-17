import Link from "next/link";
import { connection } from "next/server";
import { isVercel, getAllSessionsSummary, getShotCount } from "@/lib/db";

// This page reads live session data straight from SQLite on every
// request — connection() plus this flag force dynamic rendering so it's
// never statically cached from build time.
export const instant = false;

export default async function HomePage() {
  await connection();

  if (isVercel) {
    return (
      <div className="flex flex-1 items-center justify-center p-16">
        <p className="text-text-secondary">Demo mode: no local database</p>
      </div>
    );
  }

  const sessions = getAllSessionsSummary();

  const byEpisode = new Map();
  for (const session of sessions) {
    const key = `${session.show_code}_${session.episode_code}`;
    if (!byEpisode.has(key)) {
      byEpisode.set(key, {
        showCode: session.show_code,
        episodeCode: session.episode_code,
        sessions: [],
      });
    }
    byEpisode.get(key).sessions.push(session);
  }

  const episodeGroups = [...byEpisode.values()]
    .sort((a, b) => b.episodeCode.localeCompare(a.episodeCode))
    .map((group) => ({
      ...group,
      shotCount: getShotCount(group.showCode, group.episodeCode),
      sessions: group.sessions.sort((a, b) => {
        if (a.department !== b.department) {
          return a.department.localeCompare(b.department);
        }
        return a.pass_number - b.pass_number;
      }),
    }));

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-8 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-text-primary">Notes review trackers</h1>
        <div className="flex items-center gap-3">
          <Link
            href="/schedule"
            className="flex h-10 items-center rounded-lg border border-secondary-border bg-card-bg px-4 text-sm font-medium text-text-primary"
          >
            Schedule
          </Link>
          <Link
            href="/sessions/new"
            className="flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white"
          >
            + New session
          </Link>
        </div>
      </div>

      {episodeGroups.length === 0 && (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-card-border bg-card-bg p-16 text-center">
          <p className="text-text-secondary">No sessions yet</p>
          <Link
            href="/sessions/new"
            className="flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white"
          >
            + New session
          </Link>
        </div>
      )}

      {episodeGroups.map((group) => (
        <section key={group.showCode + group.episodeCode} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-text-primary">
            {group.showCode} {group.episodeCode}{" "}
            <span className="text-sm font-normal text-text-secondary">
              &middot; {group.shotCount} shot{group.shotCount === 1 ? "" : "s"}
            </span>
          </h2>

          <div className="overflow-hidden rounded-xl border border-card-border bg-card-bg">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-card-border text-left text-text-secondary">
                  <th className="px-4 py-2 font-medium">Session</th>
                  <th className="px-4 py-2 font-medium">Notes</th>
                  <th className="px-4 py-2 font-medium">AI flags</th>
                  <th className="px-4 py-2 font-medium">Last updated</th>
                  <th className="px-4 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {group.sessions.map((session) => (
                  <tr key={session.id} className="border-b border-card-border last:border-b-0">
                    <td className="px-4 py-2">
                      <Link
                        href={`/sessions/${session.id}`}
                        className="text-primary hover:underline"
                      >
                        {session.department} &middot; Pass {session.pass_number}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-text-primary">{session.note_count}</td>
                    <td className="px-4 py-2 text-text-primary">
                      {session.flags_prepared_at ? session.flag_count : "not prepared"}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {session.last_updated ?? "—"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Link
                        href={`/sessions/${session.id}`}
                        className="text-primary hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
