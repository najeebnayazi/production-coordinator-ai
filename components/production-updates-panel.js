"use client";

import { useState } from "react";
import { formatProductionUpdatesText } from "@/lib/productionUpdates";

function Group({ title, headingClassName = "text-text-faint", lines }) {
  if (lines.length === 0) return null;

  return (
    <div className="flex flex-col gap-1">
      <p className={`text-xs font-semibold uppercase ${headingClassName}`}>{title}</p>
      <ul className="flex flex-col gap-1">
        {lines.map((line, i) => (
          <li key={i} className="text-sm text-text-secondary">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ProductionUpdatesPanel({ data }) {
  const [copied, setCopied] = useState(false);

  const hasAny =
    data.sinceYesterday.length > 0 ||
    data.today.length > 0 ||
    data.needsAttention.length > 0 ||
    data.comingUp.length > 0;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(formatProductionUpdatesText(data));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable (permissions, insecure context) — nothing
      // destructive happened, just no feedback to show.
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-card-border bg-card-bg p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold text-text-primary">Production updates</p>
        {hasAny && (
          <button
            type="button"
            onClick={handleCopy}
            className="flex h-7 shrink-0 items-center justify-center rounded-lg bg-text-primary px-3 text-xs font-medium text-white"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        )}
      </div>

      {!hasAny ? (
        <p className="text-sm text-text-secondary">Nothing to report yet today.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <Group title="Since yesterday" lines={data.sinceYesterday} />
          <Group title="Today" lines={data.today} />
          <Group title="Needs attention" headingClassName="text-status-late-text" lines={data.needsAttention} />
          <Group title="Coming up" lines={data.comingUp} />
        </div>
      )}
    </div>
  );
}
