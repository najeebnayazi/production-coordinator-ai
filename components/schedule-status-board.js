"use client";

import { useMemo } from "react";
import { DEPARTMENTS, DEPARTMENT_COLORS } from "@/lib/constants";
import { formatShortDate } from "@/lib/scheduleChanges";
import { buildEpisodeStatusBoard } from "@/lib/episodeStatus";

const STATUS_COLOR = {
  done: "text-[#1F5E2A]",
  late: "text-red-600",
  due_today: "text-amber-600",
  upcoming: "text-text-faint",
};

const STATUS_LABEL = {
  done: "done",
  late: "late",
  due_today: "due today",
  upcoming: "upcoming",
};

function itemLabel(item) {
  return `${item.milestone}${item.type === "notes" ? " notes" : ""}`;
}

function HoverList({ items }) {
  if (items.length === 0) {
    return (
      <div className="absolute left-0 top-full z-50 mt-1 hidden w-56 rounded-lg border border-card-border bg-card-bg p-3 text-left shadow-lg group-hover:block">
        <p className="text-xs text-text-secondary">No deadlines.</p>
      </div>
    );
  }

  return (
    <div className="absolute left-0 top-full z-50 mt-1 hidden w-56 flex-col gap-1 rounded-lg border border-card-border bg-card-bg p-3 text-left shadow-lg group-hover:flex">
      {items.map((item) => (
        <p
          key={`${item.milestone}|${item.type}`}
          className={`text-xs ${STATUS_COLOR[item.status] ?? "text-text-secondary"}`}
        >
          <span className="font-medium">{itemLabel(item)}</span> &middot;{" "}
          {formatShortDate(item.due_date)} &middot; {STATUS_LABEL[item.status]}
        </p>
      ))}
    </div>
  );
}

function DepartmentCell({ data }) {
  const { cell, items } = data;

  let body;
  if (!cell) {
    body = <span className="text-text-faint">&mdash;</span>;
  } else if (cell.kind === "done") {
    body = <span className="text-lg font-semibold text-[#1F5E2A]">&#10003;</span>;
  } else {
    const colorClass =
      cell.kind === "muted"
        ? "text-text-faint"
        : cell.color === "red"
          ? "text-red-600 font-medium"
          : cell.color === "amber"
            ? "text-amber-600 font-medium"
            : "text-text-primary";
    body = <span className={colorClass}>{cell.text}</span>;
  }

  return (
    <td className="group relative border-b border-card-border px-3 py-2 text-center text-sm">
      {body}
      <HoverList items={items} />
    </td>
  );
}

function FinalCell({ final }) {
  if (!final.lastDeliveryDate) {
    return (
      <td className="border-b border-card-border px-3 py-2 text-center text-sm text-text-faint">
        &mdash;
      </td>
    );
  }

  return (
    <td className="border-b border-card-border px-3 py-2 text-center text-sm">
      <span className={final.atRisk ? "font-medium text-red-600" : "text-text-secondary"}>
        {formatShortDate(final.lastDeliveryDate)} &middot; {final.atRisk ? "at risk" : "on track"}
      </span>
    </td>
  );
}

export default function ScheduleStatusBoard({ items, doneRows, today, onSelectEpisode }) {
  const board = useMemo(() => buildEpisodeStatusBoard(items, doneRows, today), [items, doneRows, today]);

  return (
    <div className="overflow-x-auto rounded-xl border border-card-border bg-card-bg">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr>
            <th className="border-b border-card-border px-3 py-2 text-left text-xs font-semibold text-text-faint" />
            {DEPARTMENTS.map((department) => (
              <th
                key={department}
                className="border-b border-card-border px-3 py-2 text-center text-xs font-semibold"
                style={{ color: DEPARTMENT_COLORS[department] ?? undefined }}
              >
                {department}
              </th>
            ))}
            <th className="border-b border-card-border px-3 py-2 text-center text-xs font-semibold text-text-faint">
              Final
            </th>
          </tr>
        </thead>
        <tbody>
          {board.map((row) => (
            <tr key={row.episode}>
              <td className="border-b border-card-border px-3 py-2">
                <button
                  type="button"
                  onClick={() => onSelectEpisode(row.episode)}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  {row.episode}
                </button>
              </td>
              {DEPARTMENTS.map((department) => (
                <DepartmentCell key={department} data={row.departments[department]} />
              ))}
              <FinalCell final={row.final} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
