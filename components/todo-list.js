"use client";

import { useEffect, useState } from "react";
import { DEPARTMENT_COLORS } from "@/lib/constants";
import { formatShortDateTime } from "@/lib/scheduleChanges";
import { dismissalIdentity } from "@/lib/todoList";
import NotesReviewCallDialog from "@/components/notes-review-call-dialog";

const DISMISS_LABEL = "Dismiss: handled outside the app";

const BUTTON_LABEL = {
  "chase-notes": "Notes received",
  "confirm-notes": "Notes received",
  "chase-delivery": "Delivered",
  "confirm-delivery": "Delivered",
  flow: "Done",
  "book-call": "Book call",
};

function findMeetingFor(meetings, item) {
  return (
    meetings.find(
      (m) =>
        m.type === "notes_review" &&
        m.episode === item.episode &&
        m.department === item.department &&
        m.milestone === item.milestoneName
    ) ?? null
  );
}

function DismissButton({ onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={DISMISS_LABEL}
      title={DISMISS_LABEL}
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-text-faint hover:bg-page-bg hover:text-text-primary disabled:opacity-50"
    >
      &times;
    </button>
  );
}

function ToDoItem({ item, pending, onAction, onBook, onDismiss }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <div className="flex items-start gap-2.5">
        <span
          className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: DEPARTMENT_COLORS[item.department] ?? "#999" }}
          aria-hidden="true"
        />
        <div>
          <p className="text-sm text-text-secondary">
            {item.verb} &middot; <span className="font-semibold text-text-primary">{item.label}</span>
          </p>
          {item.detail && <p className="text-xs text-text-faint">{item.detail}</p>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {item.kind === "edit-call" ? (
          <button
            type="button"
            onClick={() => onBook(item)}
            className="text-xs font-medium text-primary hover:underline"
          >
            Edit
          </button>
        ) : item.kind === "book-call" ? (
          <button
            type="button"
            onClick={() => onBook(item)}
            className="flex h-7 shrink-0 items-center justify-center rounded-lg bg-text-primary px-3 text-xs font-medium text-white"
          >
            Book call
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onAction(item)}
            disabled={pending}
            className="flex h-7 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-white disabled:opacity-50"
          >
            {BUTTON_LABEL[item.kind]}
          </button>
        )}
        <DismissButton onClick={() => onDismiss(item)} disabled={pending} />
      </div>
    </div>
  );
}

function ToDoGroup({ title, headingClassName, items, pendingKeys, onAction, onBook, onDismiss }) {
  if (items.length === 0) return null;

  return (
    <div className="flex flex-col">
      <p className={`text-xs font-semibold uppercase ${headingClassName}`}>{title}</p>
      <div className="flex flex-col divide-y divide-card-border">
        {items.map((item) => (
          <ToDoItem
            key={item.key}
            item={item}
            pending={pendingKeys.has(item.key)}
            onAction={onAction}
            onBook={onBook}
            onDismiss={onDismiss}
          />
        ))}
      </div>
    </div>
  );
}

// Removes an item by key from whichever group it's in.
function removeItem(groups, key) {
  return {
    ...groups,
    overdue: groups.overdue.filter((i) => i.key !== key),
    today: groups.today.filter((i) => i.key !== key),
    laterThisWeek: groups.laterThisWeek.filter((i) => i.key !== key),
  };
}

function updateItem(groups, key, updater) {
  const apply = (list) => list.map((i) => (i.key === key ? updater(i) : i));
  return { ...groups, overdue: apply(groups.overdue), today: apply(groups.today), laterThisWeek: apply(groups.laterThisWeek) };
}

export default function ToDoList({ initialGroups, onCountsChange }) {
  const [groups, setGroups] = useState(initialGroups);
  const [pendingKeys, setPendingKeys] = useState(() => new Set());
  const [bookingItem, setBookingItem] = useState(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (!onCountsChange) return;
    const dueToday = [...groups.overdue, ...groups.today, ...groups.laterThisWeek].filter(
      (i) => i.dueToday
    ).length;
    const toDo = groups.overdue.length + groups.today.length + groups.laterThisWeek.length;
    onCountsChange({ overdue: groups.overdue.length, dueToday, toDo });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups]);

  async function handleAction(item) {
    setPendingKeys((prev) => new Set(prev).add(item.key));

    try {
      if (item.kind === "flow") {
        const res = await fetch(`/api/sessions/${item.reviewSessionId}/flow-added`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ added: true }),
        });
        if (res.ok) setGroups((prev) => removeItem(prev, item.key));
      } else {
        const res = await fetch("/api/schedule/done", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            episode: item.episode,
            department: item.department,
            milestone: item.milestoneName,
            type: item.scheduleType,
            done: true,
          }),
        });
        if (res.ok) setGroups((prev) => removeItem(prev, item.key));
      }
    } finally {
      setPendingKeys((prev) => {
        const next = new Set(prev);
        next.delete(item.key);
        return next;
      });
    }
  }

  async function handleDismiss(item, groupName) {
    setPendingKeys((prev) => new Set(prev).add(item.key));

    try {
      const identity = dismissalIdentity(item);
      const res = await fetch("/api/schedule/todo-dismissals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...identity, dismissed: true }),
      });
      if (res.ok) {
        setGroups((prev) => ({
          ...removeItem(prev, item.key),
          dismissed: [...prev.dismissed, { ...item, originalGroup: groupName }],
        }));
      }
    } finally {
      setPendingKeys((prev) => {
        const next = new Set(prev);
        next.delete(item.key);
        return next;
      });
    }
  }

  async function handleRestoreAll() {
    setRestoring(true);
    try {
      const toRestore = groups.dismissed;
      await Promise.all(
        toRestore.map((item) => {
          const identity = dismissalIdentity(item);
          return fetch("/api/schedule/todo-dismissals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...identity, dismissed: false }),
          });
        })
      );
      setGroups((prev) => {
        const next = { ...prev, dismissed: [] };
        for (const item of toRestore) {
          const { originalGroup, ...rest } = item;
          next[originalGroup] = [...next[originalGroup], rest];
        }
        next.overdue = [...next.overdue].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        next.laterThisWeek = [...next.laterThisWeek].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        return next;
      });
    } finally {
      setRestoring(false);
    }
  }

  function handleBookingSaved(meetings) {
    const item = bookingItem;
    setBookingItem(null);
    if (!item) return;

    const meeting = findMeetingFor(meetings, item);
    if (!meeting) return;

    if (item.reviewSessionId == null) {
      // A "Later this week" proactive booking prompt — nothing more to do
      // once it's booked.
      setGroups((prev) => removeItem(prev, item.key));
    } else {
      setGroups((prev) =>
        updateItem(prev, item.key, (i) => ({
          ...i,
          kind: "edit-call",
          meeting,
          detail: `Review booked · ${formatShortDateTime(meeting.start)}`,
        }))
      );
    }
  }

  const bookingDialogItem = bookingItem
    ? {
        episode: bookingItem.episode,
        department: bookingItem.department,
        milestone: bookingItem.milestoneName,
        due_date: bookingItem.dueDate,
        reviewSessionId: bookingItem.reviewSessionId,
      }
    : null;

  const isEmpty =
    groups.overdue.length === 0 && groups.today.length === 0 && groups.laterThisWeek.length === 0;

  return (
    <div className="flex flex-col gap-2 rounded-[14px] border border-card-border bg-card-bg p-5">
      <p className="font-semibold text-text-primary">Your to-do list</p>

      {isEmpty ? (
        <p className="text-sm text-text-secondary">Nothing on your list right now.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <ToDoGroup
            title="Overdue"
            headingClassName="text-status-late-text"
            items={groups.overdue}
            pendingKeys={pendingKeys}
            onAction={handleAction}
            onBook={setBookingItem}
            onDismiss={(item) => handleDismiss(item, "overdue")}
          />
          <ToDoGroup
            title="Today"
            headingClassName="text-text-faint"
            items={groups.today}
            pendingKeys={pendingKeys}
            onAction={handleAction}
            onBook={setBookingItem}
            onDismiss={(item) => handleDismiss(item, "today")}
          />
          <ToDoGroup
            title="Later this week"
            headingClassName="text-text-faint"
            items={groups.laterThisWeek}
            pendingKeys={pendingKeys}
            onAction={handleAction}
            onBook={setBookingItem}
            onDismiss={(item) => handleDismiss(item, "laterThisWeek")}
          />
        </div>
      )}

      {groups.dismissed.length > 0 && (
        <button
          type="button"
          onClick={handleRestoreAll}
          disabled={restoring}
          className="self-start text-xs font-medium text-text-primary hover:underline disabled:opacity-50"
        >
          Show dismissed ({groups.dismissed.length})
        </button>
      )}

      {bookingDialogItem && (
        <NotesReviewCallDialog
          key={bookingItem.key}
          item={bookingDialogItem}
          existingMeeting={bookingItem.meeting ?? undefined}
          onRequestClose={() => setBookingItem(null)}
          onSaved={handleBookingSaved}
        />
      )}
    </div>
  );
}
