import { connection } from "next/server";
import { isVercel, getLatestScheduleImport, getScheduleItemsForImport } from "@/lib/db";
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

  return <ScheduleWorkspace initialImportInfo={importInfo} initialItems={items} />;
}
