"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SHOW_CODE } from "@/lib/constants";
import { formatShortDate } from "@/lib/scheduleChanges";

const STORAGE_KEY = "sidebar-collapsed";

function DashboardIcon(props) {
  return (
    <svg viewBox="0 0 20 20" fill="none" {...props}>
      <rect x="3" y="3" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
      <rect x="11" y="3" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
      <rect x="3" y="11" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
      <rect x="11" y="11" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function NotesIcon(props) {
  return (
    <svg viewBox="0 0 20 20" fill="none" {...props}>
      <path
        d="M5 2.5h6l3 3v12a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5v-14a.5.5 0 0 1 .5-.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M7 9h6M7 12h6M7 15h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ScheduleIcon(props) {
  return (
    <svg viewBox="0 0 20 20" fill="none" {...props}>
      <rect x="3" y="4" width="14" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3 8h14M7 2.5v3M13 2.5v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ChevronIcon({ direction }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" width="16" height="16">
      <path
        d={direction === "left" ? "M12 4l-6 6 6 6" : "M8 4l6 6-6 6"}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const NAV_ITEMS = [
  {
    href: "/",
    label: "Today",
    Icon: DashboardIcon,
    isActive: (path) => path === "/",
    // Both of these read live data on every request, but Next's
    // client-side router cache can still serve a snapshot from before an
    // edit made elsewhere (e.g. a response just saved on a session page)
    // — neither disabling prefetch nor router.refresh() reliably
    // invalidated it under Cache Components, so these two use a full
    // page navigation instead, which always re-renders from current data.
    hardNav: true,
  },
  {
    href: "/notes",
    label: "Notes reviews",
    Icon: NotesIcon,
    isActive: (path) => path === "/notes" || path.startsWith("/sessions"),
  },
  {
    href: "/schedule",
    label: "Master schedule",
    Icon: ScheduleIcon,
    isActive: (path) => path === "/schedule",
    hardNav: true,
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);

  const [demoDate, setDemoDate] = useState(null);
  const [pendingDate, setPendingDate] = useState("");
  const [demoDateBusy, setDemoDateBusy] = useState(false);

  useEffect(() => {
    // localStorage doesn't exist during SSR, so the collapsed state can only
    // be known after mount — there's no render-time alternative here.
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(localStorage.getItem(STORAGE_KEY) === "true");
    } catch {
      // localStorage unavailable (private browsing, disabled, etc.) — default expanded.
    }
    setReady(true);

    fetch("/api/settings/demo-date")
      .then((res) => res.json())
      .then((data) => {
        if (data.demoDate) {
          setDemoDate(data.demoDate);
          setPendingDate(data.demoDate);
        }
      })
      .catch(() => {});
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Nothing to persist to — the choice just won't survive a reload.
      }
      return next;
    });
  }

  async function handleSetDemoDate() {
    if (!pendingDate) return;
    setDemoDateBusy(true);
    try {
      const res = await fetch("/api/settings/demo-date", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: pendingDate }),
      });
      const data = await res.json();
      if (res.ok) {
        setDemoDate(data.demoDate);
        window.location.reload();
      }
    } finally {
      setDemoDateBusy(false);
    }
  }

  async function handleClearDemoDate() {
    setDemoDateBusy(true);
    try {
      const res = await fetch("/api/settings/demo-date", { method: "DELETE" });
      if (res.ok) {
        setDemoDate(null);
        window.location.reload();
      }
    } finally {
      setDemoDateBusy(false);
    }
  }

  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-r border-card-border bg-card-bg ${
        ready ? "transition-[width] duration-150" : ""
      } ${collapsed ? "w-16" : "w-60"}`}
    >
      <div className={`border-b border-card-border px-4 py-4 ${collapsed ? "px-2 text-center" : ""}`}>
        {collapsed ? (
          <p className="text-xs font-semibold text-text-primary">{SHOW_CODE}</p>
        ) : (
          <>
            <p className="text-sm font-semibold leading-tight text-text-primary">
              The Tumble Toads of Pondwick
            </p>
            <p className="text-xs text-text-faint">{SHOW_CODE}</p>
          </>
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-1 p-2">
        {NAV_ITEMS.map(({ href, label, Icon, isActive, hardNav }) => {
          const active = isActive(pathname);
          const className = `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${
            collapsed ? "justify-center" : ""
          } ${
            active
              ? "bg-nav-active font-semibold text-text-primary"
              : "font-medium text-text-secondary hover:bg-page-bg hover:text-text-primary"
          }`;
          const content = (
            <>
              <Icon width={18} height={18} className="shrink-0" />
              {!collapsed && label}
            </>
          );

          return hardNav ? (
            <a
              key={href}
              href={href}
              title={collapsed ? label : undefined}
              aria-current={active ? "page" : undefined}
              className={className}
            >
              {content}
            </a>
          ) : (
            <Link
              key={href}
              href={href}
              title={collapsed ? label : undefined}
              aria-current={active ? "page" : undefined}
              className={className}
            >
              {content}
            </Link>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="flex flex-col gap-1.5 border-t border-card-border p-2">
          {demoDate && (
            <span className="inline-flex w-fit items-center rounded-full bg-nav-active px-2 py-0.5 text-xs font-medium text-text-primary">
              Demo date: {formatShortDate(demoDate)}
            </span>
          )}
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={pendingDate}
              onChange={(event) => setPendingDate(event.target.value)}
              className="h-7 flex-1 rounded border border-secondary-border px-1.5 text-xs text-text-primary"
            />
            <button
              type="button"
              onClick={handleSetDemoDate}
              disabled={demoDateBusy || !pendingDate}
              className="h-7 shrink-0 rounded border border-secondary-border px-2 text-xs font-medium text-text-primary disabled:opacity-50"
            >
              Set
            </button>
          </div>
          {demoDate && (
            <button
              type="button"
              onClick={handleClearDemoDate}
              disabled={demoDateBusy}
              className="self-start text-xs text-text-faint hover:text-text-primary disabled:opacity-50"
            >
              Clear demo date
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={toggleCollapsed}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className={`flex items-center gap-2 border-t border-card-border px-3 py-3 text-sm text-text-secondary hover:bg-page-bg hover:text-text-primary ${
          collapsed ? "justify-center" : ""
        }`}
      >
        <ChevronIcon direction={collapsed ? "right" : "left"} />
        {!collapsed && "Collapse"}
      </button>
    </aside>
  );
}
