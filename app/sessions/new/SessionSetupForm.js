"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const DEPARTMENTS = ["Storyboard", "Layout", "Animation", "Lighting"];

export default function SessionSetupForm() {
  const router = useRouter();

  const [episodeCode, setEpisodeCode] = useState("");
  const [department, setDepartment] = useState("");
  const [passNumber, setPassNumber] = useState("1");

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
        `/api/shots?show_code=PWK&episode_code=${encodeURIComponent(episode)}`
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
      formData.append("show_code", "PWK");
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
    const parsedPass = Number(passNumber);

    setStartError("");

    if (!trimmedEpisode) {
      setStartError("Enter an episode.");
      return;
    }
    if (!department) {
      setStartError("Choose a department.");
      return;
    }
    if (!Number.isInteger(parsedPass) || parsedPass < 1) {
      setStartError("Pass must be a whole number of 1 or more.");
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
          show_code: "PWK",
          episode_code: trimmedEpisode,
          department,
          pass_number: parsedPass,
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
  const canStart =
    !!trimmedEpisode &&
    !!department &&
    Number.isInteger(Number(passNumber)) &&
    Number(passNumber) >= 1 &&
    !!shotCount &&
    !starting;

  return (
    <div className="flex flex-col flex-1 items-center gap-8 p-16">
      <h1 className="text-2xl font-semibold">New Review Session</h1>

      <div className="flex w-full max-w-md flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Show</span>
          <select
            className="rounded border border-black/20 px-3 py-2 dark:border-white/20 dark:bg-black"
            value="PWK"
            disabled
          >
            <option value="PWK">PWK</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Episode</span>
          <input
            type="text"
            placeholder="e.g. 101"
            value={episodeCode}
            onChange={(e) => setEpisodeCode(e.target.value)}
            className="rounded border border-black/20 px-3 py-2 dark:border-white/20 dark:bg-black"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Department</span>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded border border-black/20 px-3 py-2 dark:border-white/20 dark:bg-black"
          >
            <option value="">Choose a department</option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Pass</span>
          <input
            type="number"
            min={1}
            step={1}
            value={passNumber}
            onChange={(e) => setPassNumber(e.target.value)}
            className="rounded border border-black/20 px-3 py-2 dark:border-white/20 dark:bg-black"
          />
        </label>
      </div>

      <div className="flex w-full max-w-md flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/10">
        <p className="font-semibold">Shot list</p>

        {!trimmedEpisode && (
          <p className="text-sm">Enter an episode to check for shots.</p>
        )}

        {trimmedEpisode && shotCountLoading && <p className="text-sm">Checking...</p>}

        {trimmedEpisode && !shotCountLoading && shotCountError && (
          <p className="text-sm text-red-600">{shotCountError}</p>
        )}

        {trimmedEpisode && !shotCountLoading && !shotCountError && shotCount !== null && (
          <p className="text-sm">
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
              className="rounded bg-black px-3 py-1.5 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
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
          <div className="flex flex-col gap-2 text-sm">
            {importResult.episodeMismatch && (
              <p className="rounded border border-yellow-400 bg-yellow-50 p-2 text-yellow-900 dark:border-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-200">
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
              <div className="flex flex-col gap-1">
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

      <div className="flex w-full max-w-md flex-col gap-2">
        <button
          onClick={handleStart}
          disabled={!canStart}
          className="rounded bg-green-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {starting ? "Starting..." : "Start"}
        </button>
        {startError && <p className="text-sm text-red-600">{startError}</p>}
      </div>
    </div>
  );
}
