"use client";

import { useState } from "react";

export default function ExcelTestPage() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleUpload() {
    if (!file) {
      setError("Choose an .xlsx file first.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/excel-test", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Request failed.");
      }

      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleDownload() {
    if (!result?.fileBase64) return;

    const byteChars = atob(result.fileBase64);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNumbers[i] = byteChars.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = result.fileName ?? "updated.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col flex-1 items-center gap-6 p-16">
      <h1 className="text-2xl font-semibold">Excel Read/Write Test</h1>

      <div className="flex items-center gap-3">
        <input
          type="file"
          accept=".xlsx"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button
          onClick={handleUpload}
          disabled={loading}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          {loading ? "Reading..." : "Read & Add Sample Row"}
        </button>
      </div>

      {error && <p className="max-w-md text-center text-red-600">{error}</p>}

      {result && (
        <div className="flex w-full max-w-2xl flex-col gap-4">
          <div>
            <p>
              <strong>Show:</strong> {result.showName}
            </p>
            <p>
              <strong>Episode:</strong> {result.episode}
            </p>
          </div>

          <div>
            <p className="font-semibold">Pass headers</p>
            <p>{result.passHeaders.join("  |  ")}</p>
          </div>

          <div>
            <p className="font-semibold">Column headers (18)</p>
            <ol className="list-inside list-decimal">
              {result.columnHeaders.map((header, i) => (
                <li key={i}>{header}</li>
              ))}
            </ol>
          </div>

          <button
            onClick={handleDownload}
            className="self-start rounded bg-green-600 px-4 py-2 text-white"
          >
            Download Updated File
          </button>
        </div>
      )}
    </div>
  );
}
