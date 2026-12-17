"use client";

import { useMemo, useRef, useState } from "react";

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default function ScheduleWorkspace({ initialImportInfo, initialItems }) {
  const [importInfo, setImportInfo] = useState(initialImportInfo);
  const [items, setItems] = useState(initialItems);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const [episodeFilter, setEpisodeFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");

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
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const episodes = useMemo(
    () => [...new Set(items.map((item) => item.episode))].sort(),
    [items]
  );
  const departments = useMemo(
    () => [...new Set(items.map((item) => item.department))].sort(),
    [items]
  );

  const dateRange = useMemo(() => {
    if (items.length === 0) return null;
    const dates = items.map((item) => item.due_date).sort();
    return { start: dates[0], end: dates[dates.length - 1] };
  }, [items]);

  const filteredItems = items.filter(
    (item) =>
      (!episodeFilter || item.episode === episodeFilter) &&
      (!departmentFilter || item.department === departmentFilter)
  );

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

      {importInfo && (
        <>
          <div className="flex flex-col gap-1 rounded-xl border border-card-border bg-card-bg p-5">
            <p className="text-sm text-text-primary">
              {items.length} deadline{items.length === 1 ? "" : "s"} across {episodes.length}{" "}
              episode{episodes.length === 1 ? "" : "s"}
              {dateRange && (
                <>
                  , {dateRange.start} to {dateRange.end}
                </>
              )}
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={episodeFilter}
              onChange={(event) => setEpisodeFilter(event.target.value)}
              className="h-9 rounded-lg border border-secondary-border px-3 text-sm text-text-primary"
            >
              <option value="">All episodes</option>
              {episodes.map((episode) => (
                <option key={episode} value={episode}>
                  {episode}
                </option>
              ))}
            </select>

            <select
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
              className="h-9 rounded-lg border border-secondary-border px-3 text-sm text-text-primary"
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-card-border bg-card-bg">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-card-border text-left text-text-secondary">
                  <th className="px-4 py-3 font-medium">Episode</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Milestone</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Due date</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item, index) => (
                  <tr
                    key={`${item.episode}-${item.department}-${item.milestone}-${item.type}-${item.due_date}-${index}`}
                    className="border-b border-card-border last:border-b-0"
                  >
                    <td className="px-4 py-2 text-text-primary">{item.episode}</td>
                    <td className="px-4 py-2 text-text-primary">{item.department}</td>
                    <td className="px-4 py-2 text-text-primary">{item.milestone}</td>
                    <td className="px-4 py-2 text-text-secondary">{capitalize(item.type)}</td>
                    <td className="px-4 py-2 text-text-secondary">{item.due_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
