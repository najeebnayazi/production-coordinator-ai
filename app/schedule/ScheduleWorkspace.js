"use client";

import { useMemo, useRef, useState } from "react";
import { groupScheduleChanges, sortByNearestDate, formatShortDate } from "@/lib/scheduleChanges";
import { buildDoneSet, isItemDone } from "@/lib/scheduleStatus";
import { SCHEDULE_SHEET_URL } from "@/lib/constants";
import ScheduleChangeLine from "@/components/schedule-change-line";
import ScheduleGrid from "@/components/schedule-grid";
import ScheduleStatusBoard from "@/components/schedule-status-board";

export default function ScheduleWorkspace({
  initialImportInfo,
  initialItems,
  initialChanges,
  initialHadPreviousImport,
  initialDoneRows,
  today,
}) {
  const [importInfo, setImportInfo] = useState(initialImportInfo);
  const [items, setItems] = useState(initialItems);
  const [changes, setChanges] = useState(initialChanges);
  const [hadPreviousImport, setHadPreviousImport] = useState(initialHadPreviousImport);
  const [doneRows, setDoneRows] = useState(initialDoneRows);
  const [markingAllDone, setMarkingAllDone] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const [viewMode, setViewMode] = useState("grid");
  const [episodeFilter, setEpisodeFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");

  function handleSelectEpisode(episode) {
    setEpisodeFilter(episode);
    setViewMode("grid");
  }

  const fileInputRef = useRef(null);

  const doneSet = useMemo(() => buildDoneSet(doneRows), [doneRows]);

  async function handleToggleDone(item, done) {
    const res = await fetch("/api/schedule/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        episode: item.episode,
        department: item.department,
        milestone: item.milestone,
        type: item.type,
        done,
      }),
    });
    const data = await res.json();
    if (res.ok) setDoneRows(data.done);
  }

  async function handleMarkAllBeforeToday() {
    const count = items.filter(
      (item) => item.due_date < today && !isItemDone(doneSet, item)
    ).length;

    if (count === 0) {
      window.alert("Nothing to mark — everything before today is already done.");
      return;
    }

    if (
      !window.confirm(
        `Mark ${count} deadline${count === 1 ? "" : "s"} before ${formatShortDate(today)} as done?`
      )
    ) {
      return;
    }

    setMarkingAllDone(true);
    try {
      const res = await fetch("/api/schedule/done/mark-all-before", { method: "POST" });
      const data = await res.json();
      if (res.ok) setDoneRows(data.done);
    } finally {
      setMarkingAllDone(false);
    }
  }

  async function handleFileChosen(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/schedule/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't import this schedule.");
      }

      setImportInfo(data.importInfo);
      setItems(data.items);
      setChanges(data.changes);
      setHadPreviousImport(data.hadPreviousImport);
      setDoneRows(data.done);
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const groupedChanges = useMemo(() => sortByNearestDate(groupScheduleChanges(changes)), [changes]);

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-6 p-8">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx"
        onChange={handleFileChosen}
        className="hidden"
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-semibold text-text-primary">Master Schedule</h1>
          <a
            href={SCHEDULE_SHEET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-primary hover:underline"
          >
            Open full schedule in Google Sheets
          </a>
        </div>

        {importInfo && (
          <div className="flex items-center gap-3">
            <p className="text-sm text-text-secondary">
              Last updated {importInfo.imported_at} &middot; {importInfo.file_name}
            </p>
            <button
              type="button"
              onClick={handleMarkAllBeforeToday}
              disabled={markingAllDone}
              className="flex h-10 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-4 text-sm font-medium text-text-primary disabled:opacity-50"
            >
              Mark everything before {formatShortDate(today)} as done
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex h-10 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-4 text-sm font-medium text-text-primary disabled:opacity-50"
            >
              {uploading ? "Importing..." : "Update schedule"}
            </button>
          </div>
        )}
      </div>

      {importInfo && (
        <div className="flex items-center gap-1 self-start rounded-lg border border-secondary-border bg-card-bg p-1">
          {[
            ["grid", "Grid"],
            ["status", "Status"],
          ].map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`flex h-8 items-center justify-center rounded-md px-4 text-sm font-medium ${
                viewMode === mode
                  ? "bg-primary text-white"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {uploadError && (
        <p className="rounded-lg border border-card-border bg-card-bg p-3 text-sm text-red-600">
          {uploadError}
        </p>
      )}

      {!importInfo && (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-card-border bg-card-bg p-16 text-center">
          <p className="text-text-secondary">
            Import the master schedule from Google Sheets: File &rarr; Download &rarr; Microsoft
            Excel (.xlsx).
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            {uploading ? "Importing..." : "Upload schedule"}
          </button>
        </div>
      )}

      {importInfo && viewMode === "grid" && hadPreviousImport && (
        <div className="flex flex-col gap-1 rounded-xl border border-card-border bg-card-bg p-5">
          <p className="text-sm text-text-primary">
            Updated {importInfo.imported_at.slice(0, 10)} &middot; {groupedChanges.length} change
            {groupedChanges.length === 1 ? "" : "s"} since the previous version.
          </p>
          {groupedChanges.length > 0 && (
            <div className="mt-2 flex flex-col divide-y divide-card-border">
              {groupedChanges.map((change) => (
                <ScheduleChangeLine
                  key={change.changeIds.join("-")}
                  change={change}
                  today={today}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {importInfo && viewMode === "grid" && (
        <ScheduleGrid
          items={items}
          today={today}
          doneRows={doneRows}
          onToggleDone={handleToggleDone}
          changes={changes}
          episodeFilter={episodeFilter}
          departmentFilter={departmentFilter}
          onEpisodeFilterChange={setEpisodeFilter}
          onDepartmentFilterChange={setDepartmentFilter}
        />
      )}

      {importInfo && viewMode === "status" && (
        <ScheduleStatusBoard
          items={items}
          doneRows={doneRows}
          today={today}
          onSelectEpisode={handleSelectEpisode}
        />
      )}
    </div>
  );
}
