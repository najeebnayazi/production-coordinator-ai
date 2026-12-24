import { isVercel, getNotesMilestonesForDepartment } from "@/lib/db";
import { REVIEW_DEPARTMENTS } from "@/lib/constants";
import SessionSetupForm from "./SessionSetupForm";

export default function NewSessionPage() {
  if (isVercel) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-4 p-16">
        <h1 className="text-2xl font-semibold text-text-primary">New Review Session</h1>
        <p className="max-w-md text-center text-text-secondary">
          Demo mode: no local database
        </p>
      </div>
    );
  }

  const milestonesByDepartment = Object.fromEntries(
    REVIEW_DEPARTMENTS.map((department) => [department, getNotesMilestonesForDepartment(department)])
  );

  return <SessionSetupForm milestonesByDepartment={milestonesByDepartment} />;
}
