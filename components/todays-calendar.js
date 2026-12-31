import Link from "next/link";
import { formatTimeOnly } from "@/lib/scheduleChanges";

const STATUS_STYLE = {
  received: "text-status-done-text",
  delivered: "text-status-done-text",
  waiting: "text-status-due-text",
};

const STATUS_LABEL = {
  received: "Received",
  delivered: "Delivered",
  waiting: "Waiting",
};

function MeetingRow({ meeting }) {
  const minutes = Math.round((new Date(meeting.end) - new Date(meeting.start)) / 60000);

  return (
    <div className="flex items-start gap-3 py-1.5">
      <span className="w-16 shrink-0 text-sm font-medium text-text-primary">
        {formatTimeOnly(meeting.start)}
      </span>
      <div className="flex flex-col">
        <p className="text-sm text-text-secondary">{meeting.title}</p>
        <p className="text-xs text-text-faint">
          {meeting.attendees.length} people &middot; {minutes} min
          {meeting.reviewSessionId != null && (
            <>
              {" "}
              &middot;{" "}
              <Link href={`/sessions/${meeting.reviewSessionId}`} className="font-medium text-primary hover:underline">
                Open notes
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export default function TodaysCalendar({ meetings, dueTodayDeadlines }) {
  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-card-border bg-card-bg p-5">
      <p className="font-semibold text-text-primary">Today&apos;s calendar</p>

      {meetings.length === 0 ? (
        <p className="text-sm text-text-secondary">No meetings today.</p>
      ) : (
        <div className="flex flex-col divide-y divide-card-border">
          {meetings.map((meeting) => (
            <MeetingRow key={`${meeting.type}|${meeting.episode}|${meeting.department}|${meeting.milestone}`} meeting={meeting} />
          ))}
        </div>
      )}

      {dueTodayDeadlines.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-card-border pt-3">
          <p className="text-xs font-semibold uppercase text-text-faint">Due today</p>
          <div className="flex flex-col gap-1">
            {dueTodayDeadlines.map((deadline) => (
              <div key={deadline.key} className="flex items-center justify-between gap-3">
                <p className="text-sm text-text-secondary">{deadline.label}</p>
                <span className={`text-xs font-medium ${STATUS_STYLE[deadline.status]}`}>
                  {STATUS_LABEL[deadline.status]}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
