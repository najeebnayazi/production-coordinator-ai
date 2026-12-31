import { ASSISTANT_NAME } from "@/lib/constants";

// The shared visual shell for every AI feature (Sprint 3, Story 6) — a
// lavender-tinted panel with Runner's header, used by the Dashboard's
// follow-ups panel and (Sprint 5) the asset breakdown. `children` is the
// panel's own content; inner cards within it should use <RunnerCard>.
export default function RunnerPanel({ subtitle, children }) {
  return (
    <div className="flex flex-col gap-4 rounded-[14px] border-[1.5px] border-runner-border bg-runner-bg p-5">
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-runner-accent text-sm font-bold text-white"
          aria-hidden="true"
        >
          R
        </div>
        <div>
          <p className="font-semibold text-text-primary">{ASSISTANT_NAME}</p>
          {subtitle && <p className="text-xs text-runner-text">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

// An inner card within a RunnerPanel — white against the panel's lavender
// tint, with the lighter Runner-specific border.
export function RunnerCard({ children, className = "" }) {
  return (
    <div
      className={`flex flex-col gap-1.5 rounded-lg border border-runner-card-border bg-white p-3 ${className}`}
    >
      {children}
    </div>
  );
}
