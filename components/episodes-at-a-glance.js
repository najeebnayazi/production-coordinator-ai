import Link from "next/link";
import { DEPARTMENTS, DEPARTMENT_COLORS } from "@/lib/constants";
import { formatShortDate } from "@/lib/scheduleChanges";
import { buildEpisodeStatusBoard } from "@/lib/episodeStatus";

function DepartmentCell({ cell }) {
  if (!cell) {
    return (
      <td className="border-b border-card-border px-3 py-2 text-center text-sm text-text-faint">&mdash;</td>
    );
  }
  if (cell.kind === "done") {
    return (
      <td className="border-b border-card-border px-3 py-2 text-center text-sm">
        <span className="text-lg font-semibold text-status-done-text">&#10003;</span>
      </td>
    );
  }

  const colorClass =
    cell.kind === "muted"
      ? "text-text-faint"
      : cell.color === "red"
        ? "font-medium text-status-late-text"
        : cell.color === "amber"
          ? "font-medium text-status-due-text"
          : "text-text-primary";

  return (
    <td className="border-b border-card-border px-3 py-2 text-center text-sm">
      <span className={colorClass}>{cell.text}</span>
    </td>
  );
}

function FinalCell({ final }) {
  if (!final.lastDeliveryDate) {
    return (
      <td className="border-b border-card-border px-3 py-2 text-center text-sm text-text-faint">&mdash;</td>
    );
  }

  return (
    <td className="border-b border-card-border px-3 py-2 text-center text-sm">
      <span
        className={`font-medium ${final.atRisk ? "text-status-late-text" : "text-status-done-text"}`}
      >
        {formatShortDate(final.lastDeliveryDate)} &middot; {final.atRisk ? "at risk" : "on track"}
      </span>
    </td>
  );
}

export default function EpisodesAtAGlance({ items, doneRows, today }) {
  const board = buildEpisodeStatusBoard(items, doneRows, today);

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-card-border bg-card-bg p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold text-text-primary">Episodes at a glance</p>
        <Link href="/schedule" className="shrink-0 text-xs font-medium text-primary hover:underline">
          Open master schedule
        </Link>
      </div>

      {board.length === 0 ? (
        <p className="text-sm text-text-secondary">No schedule imported yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="border-b border-card-border px-3 py-2 text-left text-xs font-semibold text-text-faint" />
                {DEPARTMENTS.map((department) => (
                  <th
                    key={department}
                    className="border-b-[3px] px-3 py-2 text-center text-xs font-semibold text-text-primary"
                    style={{ borderBottomColor: DEPARTMENT_COLORS[department] ?? "#999" }}
                  >
                    {department}
                  </th>
                ))}
                <th className="border-b border-card-border px-3 py-2 text-center text-xs font-semibold text-text-faint">
                  Final delivery
                </th>
              </tr>
            </thead>
            <tbody>
              {board.map((row) => (
                <tr key={row.episode}>
                  <td className="border-b border-card-border px-3 py-2 text-sm font-medium text-text-primary">
                    {row.episode}
                  </td>
                  {DEPARTMENTS.map((department) => (
                    <DepartmentCell key={department} cell={row.departments[department].cell} />
                  ))}
                  <FinalCell final={row.final} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
