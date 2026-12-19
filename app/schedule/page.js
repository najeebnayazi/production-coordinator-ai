import { connection } from "next/server";
import {
  isVercel,
  getLatestScheduleImport,
  getScheduleItemsForImport,
  getScheduleChangesForImport,
  getPreviousScheduleImport,
  getScheduleDoneMap,
} from "@/lib/db";
import { getTodayDateString } from "@/lib/today";
import ScheduleWorkspace from "./ScheduleWorkspace";

// Reads live schedule data straight from SQLite on every request.
export const instant = false;

export default async function SchedulePage() {
  await connection();

  if (isVercel) {
    return (
      <div className="flex flex-1 items-center justify-center p-16">
        <p className="text-text-secondary">Demo mode: no local database</p>
      </div>
    );
  }

  const importInfo = getLatestScheduleImport();
  const items = importInfo ? getScheduleItemsForImport(importInfo.id) : [];
  const changes = importInfo ? getScheduleChangesForImport(importInfo.id) : [];
  const hadPreviousImport = importInfo ? getPreviousScheduleImport(importInfo.id) !== null : false;
  const doneRows = getScheduleDoneMap();

  return (
    <ScheduleWorkspace
      initialImportInfo={importInfo}
      initialItems={items}
      initialChanges={changes}
      initialHadPreviousImport={hadPreviousImport}
      initialDoneRows={doneRows}
      today={getTodayDateString()}
    />
  );
}
