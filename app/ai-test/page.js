"use client";

import { useState } from "react";

export default function AiTestPage() {
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleClick() {
    setLoading(true);
    setError("");
    setReply("");

    try {
      const res = await fetch("/api/ai-test", { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Request failed");
      }

      setReply(data.reply);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 items-center justify-center gap-6 p-16">
      <h1 className="text-2xl font-semibold">AI Connection Test</h1>

      <button
        onClick={handleClick}
        disabled={loading}
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {loading ? "Asking Claude..." : "Test Connection"}
      </button>

      {reply && <p className="max-w-md text-center">{reply}</p>}
      {error && <p className="max-w-md text-center text-red-600">{error}</p>}
    </div>
  );
}
