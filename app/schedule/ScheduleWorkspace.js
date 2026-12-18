"use client";

import { useMemo, useRef, useState } from "react";
import { groupScheduleChanges, sortByNearestDate } from "@/lib/scheduleChanges";
import ScheduleChangeLine from "@/components/schedule-change-line";
import ScheduleGrid from "@/components/schedule-grid";

export default function ScheduleWorkspace({
  initialImportInfo,
  initialItems,
  initialChanges,
  initialHadPreviousImport,
  today,
}) {
  const [importInfo, setImportInfo] = useState(initialImportInfo);
  const [items, setItems] = useState(initialItems);
  const [changes, setChanges] = useState(initialChanges);
  const [hadPreviousImport, setHadPreviousImport] = useState(initialHadPreviousImport);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const fileInputRef = useRef(null);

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
        <h1 className="text-2xl font-semibold text-text-primary">Master Schedule</h1>

        {importInfo && (
          <div className="flex items-center gap-3">
            <p className="text-sm text-text-secondary">
              Last updated {importInfo.imported_at} &middot; {importInfo.file_name}
            </p>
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

      {importInfo && hadPreviousImport && (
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

      {importInfo && <ScheduleGrid items={items} today={today} />}
    </div>
  );
}
