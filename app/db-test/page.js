"use client";

import { useState } from "react";

export default function DbTestPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const res = await fetch("/api/db-test");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Request failed.");
      }

      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 items-center justify-center gap-6 p-16">
      <h1 className="text-2xl font-semibold">Local Database Test</h1>

      <button
        onClick={handleClick}
        disabled={loading}
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {loading ? "Checking..." : "Check Database"}
      </button>

      {message && <p className="max-w-md text-center">{message}</p>}
      {error && <p className="max-w-md text-center text-red-600">{error}</p>}
    </div>
  );
}
