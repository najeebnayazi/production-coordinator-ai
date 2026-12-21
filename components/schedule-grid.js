"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DEPARTMENTS, DEPARTMENT_COLORS } from "@/lib/constants";
import {
  addDays,
  buildGridColumns,
  buildGridRows,
  canGoEarlier,
  canGoLater,
  clampWindowStart,
  defaultWindowStart,
  formatWindowLabel,
  getCellItems,
  indexItemsByCell,
  scheduleDateRange,
} from "@/lib/scheduleGrid";
import { buildDoneSet, deadlineStatus } from "@/lib/scheduleStatus";
import { formatShortDate } from "@/lib/scheduleChanges";

const LABEL_COL_WIDTH = 140;
const WEEKDAY_COL_WIDTH = 28;
const WEEKEND_COL_WIDTH = 18;
const HEADER_ROW_HEIGHT = 26;

function episodeNumber(episode) {
  return episode.split("_").pop();
}

function formatCellDate(dateStr) {
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function EpisodeChip({ item, status, isOpen, onToggle, onToggleDone, movedFrom, dimmed }) {
  const color = DEPARTMENT_COLORS[item.department] ?? "#5F5E5A";
  const isNotes = item.type === "notes";
  const isDone = status === "done";
  const isLate = status === "late";

  const doneLabel = item.type === "notes" ? "Notes in" : "Delivered";

  return (
    <div className={`relative ${dimmed ? "opacity-30" : ""}`}>
      <button
        type="button"
        onClick={onToggle}
        className="relative flex h-5 w-full items-center justify-center rounded text-[11px] font-medium"
        style={{
          ...(isNotes
            ? { border: `1px solid ${color}`, color }
            : { backgroundColor: `${color}1A`, color }),
          ...(isLate ? { boxShadow: "0 0 0 1.5px #dc2626" } : {}),
        }}
      >
        {episodeNumber(item.episode)}
        {isDone && (
          <span
            className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-[#1F5E2A] text-[7px] leading-none text-white"
            aria-hidden="true"
          >
            &#10003;
          </span>
        )}
        {movedFrom && (
          <span
            className="absolute -left-0.5 -top-0.5 h-2 w-2 rounded-full bg-blue-500"
            title={`Moved from ${formatShortDate(movedFrom)}`}
            aria-hidden="true"
          />
        )}
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full z-50 mt-1 w-48 rounded-lg border border-card-border bg-card-bg p-3 text-left shadow-lg">
          <p className="text-sm font-medium text-text-primary">{item.episode}</p>
          <p className="text-xs text-text-secondary">{item.department}</p>
          <p className="text-xs text-text-secondary">{item.milestone}</p>
          <p className="text-xs text-text-secondary">
            {item.type === "notes" ? "Notes due" : "Delivery"}
          </p>
          <p className="mt-1 text-xs font-medium text-text-primary">
            {formatCellDate(item.due_date)}
          </p>
          <button
            type="button"
            onClick={() => onToggleDone(item, !isDone)}
            className="mt-2 flex h-7 w-full items-center justify-center rounded-lg bg-primary text-xs font-medium text-white"
          >
            {isDone ? "Undo" : doneLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export default function ScheduleGrid({
  items,
  today,
  doneRows = [],
  onToggleDone,
  changes = [],
  episodeFilter = "",
  departmentFilter = "",
  onEpisodeFilterChange,
  onDepartmentFilterChange,
}) {
  const [windowStart, setWindowStart] = useState(() => defaultWindowStart(new Date(`${today}T00:00:00`)));
  const [openKey, setOpenKey] = useState(null);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpenKey(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const { min: scheduleMinDate, max: scheduleMaxDate } = useMemo(
    () => scheduleDateRange(items),
    [items]
  );

  const columns = useMemo(() => buildGridColumns(windowStart, today), [windowStart, today]);
  const rows = useMemo(() => buildGridRows(items), [items]);
  const cellIndex = useMemo(() => indexItemsByCell(items), [items]);
  const doneSet = useMemo(() => buildDoneSet(doneRows), [doneRows]);

  const episodeOptions = useMemo(
    () => [...new Set(items.map((item) => item.episode))].sort(),
    [items]
  );

  // Only "moved" changes have an old date to show — "added"/"removed"
  // items already signal themselves by being absent from (or new to) the
  // grid, so they get no dot.
  const movedFromByItem = useMemo(() => {
    const map = new Map();
    for (const change of changes) {
      if (change.change_type !== "moved") continue;
      map.set(`${change.episode}|${change.department}|${change.milestone}|${change.type}`, change.old_date);
    }
    return map;
  }, [changes]);

  function goTo(nextStart) {
    setWindowStart(clampWindowStart(nextStart, scheduleMinDate, scheduleMaxDate));
    setOpenKey(null);
  }

  const tableWidth =
    LABEL_COL_WIDTH +
    columns.reduce((sum, c) => sum + (c.isWeekend ? WEEKEND_COL_WIDTH : WEEKDAY_COL_WIDTH), 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => goTo(addDays(windowStart, -7))}
          disabled={!canGoEarlier(windowStart, scheduleMinDate)}
          className="flex h-9 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-3 text-sm font-medium text-text-primary disabled:opacity-40"
        >
          &larr; Previous week
        </button>
        <button
          type="button"
          onClick={() => goTo(defaultWindowStart(new Date(`${today}T00:00:00`)))}
          className="flex h-9 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-3 text-sm font-medium text-text-primary"
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => goTo(addDays(windowStart, 7))}
          disabled={!canGoLater(windowStart, scheduleMaxDate)}
          className="flex h-9 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-3 text-sm font-medium text-text-primary disabled:opacity-40"
        >
          Next week &rarr;
        </button>
        <span className="text-sm font-medium text-text-primary">
          {formatWindowLabel(windowStart)}
        </span>

        <select
          value={episodeFilter}
          onChange={(e) => onEpisodeFilterChange?.(e.target.value)}
          className="ml-auto h-9 rounded-lg border border-secondary-border bg-card-bg px-2 text-sm text-text-primary"
        >
          <option value="">All episodes</option>
          {episodeOptions.map((episode) => (
            <option key={episode} value={episode}>
              {episode}
            </option>
          ))}
        </select>
        <select
          value={departmentFilter}
          onChange={(e) => onDepartmentFilterChange?.(e.target.value)}
          className="h-9 rounded-lg border border-secondary-border bg-card-bg px-2 text-sm text-text-primary"
        >
          <option value="">All departments</option>
          {DEPARTMENTS.map((department) => (
            <option key={department} value={department}>
              {department}
            </option>
          ))}
        </select>
      </div>

      <div
        ref={containerRef}
        className="max-h-[560px] overflow-auto rounded-xl border border-card-border bg-card-bg"
      >
        <table className="border-collapse text-sm" style={{ tableLayout: "fixed", width: tableWidth }}>
          <colgroup>
            <col style={{ width: LABEL_COL_WIDTH }} />
            {columns.map((column) => (
              <col
                key={column.dateStr}
                style={{ width: column.isWeekend ? WEEKEND_COL_WIDTH : WEEKDAY_COL_WIDTH }}
              />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th
                className="sticky left-0 z-30 border-b border-card-border bg-card-bg"
                style={{ top: 0, height: HEADER_ROW_HEIGHT }}
              />
              {columns.map((column) => (
                <th
                  key={column.dateStr}
                  className="sticky z-20 border-b border-card-border bg-card-bg text-left text-[11px] font-medium text-text-faint"
                  style={{ top: 0, height: HEADER_ROW_HEIGHT }}
                >
                  {column.monthChanged && column.month}
                </th>
              ))}
            </tr>
            <tr>
              <th
                className="sticky left-0 z-30 border-b border-card-border bg-card-bg"
                style={{ top: HEADER_ROW_HEIGHT, height: HEADER_ROW_HEIGHT }}
              />
              {columns.map((column) => (
                <th
                  key={column.dateStr}
                  className={`sticky z-20 border-b border-card-border text-center text-[11px] font-medium ${
                    column.isToday
                      ? "bg-primary text-white"
                      : column.isWeekend
                        ? "bg-page-bg text-text-faint"
                        : "bg-card-bg text-text-secondary"
                  }`}
                  style={{ top: HEADER_ROW_HEIGHT, height: HEADER_ROW_HEIGHT }}
                >
                  {column.weekday[0]} {column.day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              if (departmentFilter && row.department !== departmentFilter) return null;

              if (row.kind === "department") {
                return (
                  <tr key={row.key}>
                    <td
                      className="sticky left-0 z-10 border-b border-card-border bg-page-bg px-2 py-1 text-xs font-semibold text-text-primary"
                      colSpan={1}
                    >
                      {row.department}
                    </td>
                    <td
                      className="border-b border-card-border bg-page-bg"
                      colSpan={columns.length}
                    />
                  </tr>
                );
              }

              const isNotes = row.type === "notes";

              return (
                <tr key={row.key}>
                  <td className="sticky left-0 z-10 border-b border-card-border bg-card-bg px-2 py-1">
                    <span
                      className={
                        isNotes
                          ? "pl-3 text-[11px] italic text-text-faint"
                          : "text-xs font-medium text-text-primary"
                      }
                    >
                      {isNotes ? "notes due" : row.milestone}
                    </span>
                  </td>
                  {columns.map((column) => {
                    const cellItems = getCellItems(
                      cellIndex,
                      row.department,
                      row.milestone,
                      row.type,
                      column.dateStr
                    );

                    return (
                      <td
                        key={column.dateStr}
                        className={`border-b border-card-border px-0.5 py-0.5 align-middle ${
                          column.isWeekend ? "bg-page-bg/60" : ""
                        }`}
                      >
                        <div className="flex flex-col gap-0.5">
                          {cellItems.map((item) => {
                            const key = `${item.episode}|${item.department}|${item.milestone}|${item.type}|${item.due_date}`;
                            const status = deadlineStatus(item, doneSet, today);
                            return (
                              <EpisodeChip
                                key={key}
                                item={item}
                                status={status}
                                isOpen={openKey === key}
                                onToggle={() => setOpenKey((current) => (current === key ? null : key))}
                                onToggleDone={(it, done) => {
                                  onToggleDone?.(it, done);
                                  setOpenKey(null);
                                }}
                                movedFrom={movedFromByItem.get(
                                  `${item.episode}|${item.department}|${item.milestone}|${item.type}`
                                )}
                                dimmed={Boolean(episodeFilter) && item.episode !== episodeFilter}
                              />
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
