import { isVercel, getSetting } from "@/lib/db";
import { toDateString } from "@/lib/scheduleGrid";
import { DEMO_DATE_KEY } from "@/lib/constants";

// Single source of truth for "today" across the app. Returns the demo date
// when one is set (see the sidebar control), otherwise the real clock.
// This file is server-only (it reaches lib/db.js) — client components
// needing date math should go through lib/scheduleGrid.js's toDateString
// instead of importing from here.
export function getToday() {
  if (!isVercel) {
    const demoDate = getSetting(DEMO_DATE_KEY);
    if (demoDate) return new Date(`${demoDate}T00:00:00`);
  }
  return new Date();
}

export function getTodayDateString() {
  return toDateString(getToday());
}

export function getDemoDate() {
  return isVercel ? null : getSetting(DEMO_DATE_KEY);
}

export { DEMO_DATE_KEY };
