"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SHOW_CODE, REVIEW_DEPARTMENTS } from "@/lib/constants";

export default function SessionSetupForm({ milestonesByDepartment }) {
  const router = useRouter();

  const [episodeCode, setEpisodeCode] = useState("");
  const [department, setDepartment] = useState("");
  const [milestone, setMilestone] = useState("");

  const [shotCount, setShotCount] = useState(null); // null = not checked yet
  const [shotCountLoading, setShotCountLoading] = useState(false);
  const [shotCountError, setShotCountError] = useState("");

  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState("");
  const [importing, setImporting] = useState(false);

  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");

  const fileInputRef = useRef(null);
  const debounceRef = useRef(null);

  async function checkShotCount(episode) {
    setShotCountLoading(true);
    setShotCountError("");

    try {
      const res = await fetch(
        `/api/shots?show_code=${SHOW_CODE}&episode_code=${encodeURIComponent(episode)}`
      );
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't check shots.");
      }

      setShotCount(data.count);
    } catch (err) {
      setShotCountError(err.message);
      setShotCount(null);
    } finally {
      setShotCountLoading(false);
    }
  }

  useEffect(() => {
    clearTimeout(debounceRef.current);

    const trimmed = episodeCode.trim();
    setShotCount(null);
    setShotCountError("");
    setImportResult(null);
    setImportError("");

    if (!trimmed) return;

    debounceRef.current = setTimeout(() => checkShotCount(trimmed), 400);

    return () => clearTimeout(debounceRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episodeCode]);

  async function handleImport() {
    const trimmedEpisode = episodeCode.trim();
    const file = fileInputRef.current?.files?.[0];

    if (!trimmedEpisode) {
      setImportError("Enter an episode first.");
      return;
    }
    if (!file) {
      setImportError("Choose a CSV file first.");
      return;
    }

    setImporting(true);
    setImportError("");
    setImportResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("show_code", SHOW_CODE);
      formData.append("episode_code", trimmedEpisode);

      const res = await fetch("/api/shots/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Import failed.");
      }

      setImportResult(data);
      setShotCount(data.totalShotsNow);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImporting(false);
    }
  }

  async function handleStart() {
    const trimmedEpisode = episodeCode.trim();

    setStartError("");

    if (!trimmedEpisode) {
      setStartError("Enter an episode.");
      return;
    }
    if (!department) {
      setStartError("Choose a department.");
      return;
    }
    if (!milestone) {
      setStartError("Choose a milestone.");
      return;
    }
    if (!shotCount) {
      setStartError("Upload a Flow export with at least one shot first.");
      return;
    }

    setStarting(true);

    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          show_code: SHOW_CODE,
          episode_code: trimmedEpisode,
          department,
          milestone,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Couldn't start the session.");
      }

      router.push(`/sessions/${data.id}`);
    } catch (err) {
      setStartError(err.message);
      setStarting(false);
    }
  }

  const trimmedEpisode = episodeCode.trim();
  const milestoneOptions = department ? milestonesByDepartment[department] ?? [] : [];
  const canStart = !!trimmedEpisode && !!department && !!milestone && !!shotCount && !starting;

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 p-8">
      <h1 className="text-2xl font-semibold text-text-primary">New Review Session</h1>

      <div className="flex w-full flex-col gap-4 rounded-xl border border-card-border bg-card-bg p-5">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-text-primary">Show</span>
          <select
            className="h-10 rounded-lg border border-secondary-border px-3 text-text-primary"
            value={SHOW_CODE}
            disabled
          >
            <option value={SHOW_CODE}>{SHOW_CODE}</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-text-primary">Episode</span>
          <input
            type="text"
            placeholder="e.g. 101"
            value={episodeCode}
            onChange={(e) => setEpisodeCode(e.target.value)}
            className="h-10 rounded-lg border border-secondary-border px-3 text-text-primary"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-text-primary">Department</span>
          <select
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setMilestone("");
            }}
            className="h-10 rounded-lg border border-secondary-border px-3 text-text-primary"
          >
            <option value="">Choose a department</option>
            {REVIEW_DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-text-primary">Milestone</span>
          <select
            value={milestone}
            onChange={(e) => setMilestone(e.target.value)}
            disabled={!department}
            className="h-10 rounded-lg border border-secondary-border px-3 text-text-primary disabled:opacity-50"
          >
            <option value="">
              {department ? "Choose a milestone" : "Choose a department first"}
            </option>
            {milestoneOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {department && milestoneOptions.length === 0 && (
            <p className="text-xs text-red-600">
              No notes deadlines for {department} in the latest schedule import.
            </p>
          )}
        </label>
      </div>

      <div className="flex w-full flex-col gap-3 rounded-xl border border-card-border bg-card-bg p-5">
        <p className="font-semibold text-text-primary">Shot list</p>

        {!trimmedEpisode && (
          <p className="text-sm text-text-secondary">Enter an episode to check for shots.</p>
        )}

        {trimmedEpisode && shotCountLoading && (
          <p className="text-sm text-text-secondary">Checking...</p>
        )}

        {trimmedEpisode && !shotCountLoading && shotCountError && (
          <p className="text-sm text-red-600">{shotCountError}</p>
        )}

        {trimmedEpisode && !shotCountLoading && !shotCountError && shotCount !== null && (
          <p className="text-sm text-text-secondary">
            {shotCount > 0
              ? `${shotCount} shot${shotCount === 1 ? "" : "s"} loaded.`
              : "No shots yet for this episode. Upload a Flow export (CSV) to continue."}
          </p>
        )}

        {trimmedEpisode && (
          <div className="flex items-center gap-3">
            <input ref={fileInputRef} type="file" accept=".csv" />
            <button
              onClick={handleImport}
              disabled={importing}
              className="flex h-10 items-center justify-center rounded-lg border border-secondary-border bg-card-bg px-4 text-sm font-medium text-text-primary disabled:opacity-50"
            >
              {importing
                ? "Importing..."
                : shotCount
                ? "Upload Updated Export"
                : "Upload Flow Export"}
            </button>
          </div>
        )}

        {importError && <p className="text-sm text-red-600">{importError}</p>}

        {importResult && (
          <div className="flex flex-col gap-2 text-sm text-text-primary">
            {importResult.episodeMismatch && (
              <p className="rounded-lg border border-amber-400 bg-amber-50 p-2 text-amber-900">
                This file looks like it&apos;s for episode{" "}
                <strong>{importResult.episodeMismatch.detectedEpisode}</strong>,
                but you&apos;re importing into episode{" "}
                <strong>{importResult.episodeMismatch.expectedEpisode}</strong>.
                Upload the shot list for episode{" "}
                {importResult.episodeMismatch.expectedEpisode}, or change the
                Episode field above to{" "}
                {importResult.episodeMismatch.detectedEpisode}.
              </p>
            )}

            {importResult.shotsFound === 0 ? (
              <p>No shots were found in this file.</p>
            ) : (
              <p>
                This file listed {importResult.shotsFound} shot
                {importResult.shotsFound === 1 ? "" : "s"}.{" "}
                {importResult.newCount > 0 &&
                  `${importResult.newCount} ${
                    importResult.newCount === 1 ? "was" : "were"
                  } new and got added. `}
                {importResult.alreadyThereCount > 0 &&
                  `${importResult.alreadyThereCount} ${
                    importResult.alreadyThereCount === 1 ? "was" : "were"
                  } already in the list.`}
              </p>
            )}

            {importResult.notSaved.length > 0 && (
              <div className="flex flex-col gap-1 text-text-secondary">
                <p>
                  {importResult.notSaved.length} row
                  {importResult.notSaved.length === 1 ? "" : "s"} couldn&apos;t
                  be saved:
                </p>
                <ul className="list-inside list-disc">
                  {importResult.notSaved.map((row, i) => (
                    <li key={i}>
                      {row.value === "" ? "(blank row)" : `"${row.value}"`}{" "}
                      &mdash; {row.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex w-full flex-col gap-2">
        <button
          onClick={handleStart}
          disabled={!canStart}
          className="flex h-10 items-center justify-center rounded-lg bg-primary text-sm font-medium text-white disabled:opacity-50"
        >
          {starting ? "Starting..." : "Start"}
        </button>
        {startError && <p className="text-sm text-red-600">{startError}</p>}
      </div>
    </div>
  );
}
