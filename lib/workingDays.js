// Weekday math for the dashboard — Monday through Friday, holidays ignored
// for now.

import { addDays } from "@/lib/scheduleGrid";

export function isWeekend(date) {
  const day = date.getDay();
  return day === 0 || day === 6;
}

export function previousWorkingDay(date) {
  let prev = addDays(date, -1);
  while (isWeekend(prev)) prev = addDays(prev, -1);
  return prev;
}

export function nextWorkingDay(date) {
  let next = addDays(date, 1);
  while (isWeekend(next)) next = addDays(next, 1);
  return next;
}

// The next `count` working days strictly after `date` (today itself is
// never included).
export function nextWorkingDays(date, count) {
  const days = [];
  let current = date;
  while (days.length < count) {
    current = nextWorkingDay(current);
    days.push(current);
  }
  return days;
}
