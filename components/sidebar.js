"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SHOW_CODE } from "@/lib/constants";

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
  { href: "/", label: "Dashboard", Icon: DashboardIcon, isActive: (path) => path === "/" },
  {
    href: "/notes",
    label: "Notes Review",
    Icon: NotesIcon,
    isActive: (path) => path === "/notes" || path.startsWith("/sessions"),
  },
  {
    href: "/schedule",
    label: "Master Schedule",
    Icon: ScheduleIcon,
    isActive: (path) => path === "/schedule",
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);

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
        {NAV_ITEMS.map(({ href, label, Icon, isActive }) => {
          const active = isActive(pathname);
          return (
            <Link
              key={href}
              href={href}
              title={collapsed ? label : undefined}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                collapsed ? "justify-center" : ""
              } ${
                active
                  ? "bg-primary text-white"
                  : "text-text-secondary hover:bg-page-bg hover:text-text-primary"
              }`}
            >
              <Icon width={18} height={18} className="shrink-0" />
              {!collapsed && label}
            </Link>
          );
        })}
      </nav>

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
