// Single source of truth for "today" across the app. For now this is just
// the real clock; a later story adds a demo-date setting that overrides it
// here, so every caller picks up the change automatically.
export function getToday() {
  return new Date();
}

export function toDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayDateString() {
  return toDateString(getToday());
}
