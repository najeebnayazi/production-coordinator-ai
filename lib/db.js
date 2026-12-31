import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { DEMO_DATE_KEY } from "@/lib/constants";

export const isVercel = process.env.VERCEL === "1";

function pad2(n) {
  return String(n).padStart(2, "0");
}

// "Now", for timestamps that must stay consistent with getToday() —
// currently just schedule_done.done_at. Plain CURRENT_TIMESTAMP (used by
// every other timestamp column: created_at, imported_at, notes_changed_at,
// ...) is UTC and has no idea a demo date exists, so a done item's date
// would almost never land in getToday()'s "today" or "last 7 days" window
// during demo-date testing. When a demo date is set, this is that date
// plus the real clock's time-of-day; otherwise it's just the real "now".
// Formatted as local "YYYY-MM-DD HH:MM:SS" — the same shape
// CURRENT_TIMESTAMP produces, but local instead of UTC, since that's what
// getToday()/toDateString() compare against.
function getNowString() {
  const real = new Date();
  let effective = real;

  if (!isVercel) {
    const demoDate = getSetting(DEMO_DATE_KEY);
    if (demoDate) {
      const [year, month, day] = demoDate.split("-").map(Number);
      effective = new Date(
        year,
        month - 1,
        day,
        real.getHours(),
        real.getMinutes(),
        real.getSeconds()
      );
    }
  }

  return (
    `${effective.getFullYear()}-${pad2(effective.getMonth() + 1)}-${pad2(effective.getDate())} ` +
    `${pad2(effective.getHours())}:${pad2(effective.getMinutes())}:${pad2(effective.getSeconds())}`
  );
}

// Defaults to the real database — set DB_PATH to point testing at a
// separate file (e.g. data/test.db) instead. The real data/app.db is
// never renamed, swapped, or restored for testing; this is the only knob.
const DB_PATH = process.env.DB_PATH
  ? path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.DB_PATH)
  : path.join(process.cwd(), "data", "app.db");
const DB_DIR = path.dirname(DB_PATH);

let db = null;

function getDb() {
  if (db) return db;

  fs.mkdirSync(DB_DIR, { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA foreign_keys = ON");

  // One-time migration: the flags table's CHECK constraint changed (Sprint 2
  // added needs_direction/approval_pending, dropped unclear). Only drop and
  // recreate if the stored schema doesn't already have the new constraint —
  // otherwise this would wipe real flag data on every future restart.
  const existingFlagsTable = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='flags'")
    .get();

  if (!existingFlagsTable || !existingFlagsTable.sql.includes("needs_direction")) {
    db.exec("DROP TABLE IF EXISTS flags");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS connection_test (
      id INTEGER PRIMARY KEY,
      message TEXT NOT NULL
    )
  `);

  const { count } = db
    .prepare("SELECT COUNT(*) AS count FROM connection_test")
    .get();

  if (count === 0) {
    db.prepare("INSERT INTO connection_test (id, message) VALUES (?, ?)").run(
      1,
      "Local database connected"
    );
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS notes_templates (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS template_columns (
      id INTEGER PRIMARY KEY,
      notes_template_id INTEGER NOT NULL REFERENCES notes_templates(id),
      column_name TEXT NOT NULL,
      column_role TEXT NOT NULL CHECK (column_role IN (
        'shot_code', 'director_note', 'client_note', 'drawover', 'ai_flags', 'response'
      )),
      position INTEGER NOT NULL,
      is_key_column INTEGER NOT NULL DEFAULT 0 CHECK (is_key_column IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS shots (
      id INTEGER PRIMARY KEY,
      show_code TEXT NOT NULL,
      episode_code TEXT NOT NULL,
      shot_code TEXT NOT NULL,
      flow_shot_id TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (show_code, episode_code, shot_code)
    );

    CREATE TABLE IF NOT EXISTS review_sessions (
      id INTEGER PRIMARY KEY,
      show_code TEXT NOT NULL,
      episode_code TEXT NOT NULL,
      department TEXT NOT NULL,
      pass_number INTEGER NOT NULL,
      notes_template_id INTEGER NOT NULL REFERENCES notes_templates(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      flags_prepared_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY,
      review_session_id INTEGER NOT NULL REFERENCES review_sessions(id),
      shot_code TEXT,
      note_source TEXT NOT NULL CHECK (note_source IN ('director', 'client')),
      note_text TEXT NOT NULL,
      match_confidence TEXT NOT NULL CHECK (match_confidence IN ('high', 'medium', 'low')),
      match_reason TEXT,
      response TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS flags (
      id INTEGER PRIMARY KEY,
      note_id INTEGER NOT NULL REFERENCES notes(id),
      flag_type TEXT NOT NULL CHECK (flag_type IN (
        'other_department', 'repeat', 'contradicts_earlier_pass',
        'director_vs_client', 'needs_direction', 'approval_pending', 'budget_risk'
      )),
      flag_detail TEXT NOT NULL,
      confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
      is_edited INTEGER NOT NULL DEFAULT 0 CHECK (is_edited IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS drawover_references (
      id INTEGER PRIMARY KEY,
      review_session_id INTEGER NOT NULL REFERENCES review_sessions(id),
      file_name TEXT NOT NULL,
      file_location TEXT NOT NULL,
      shot_code TEXT,
      match_confidence TEXT NOT NULL CHECK (match_confidence IN ('high', 'medium', 'low'))
    );

    CREATE TABLE IF NOT EXISTS shot_responses (
      id INTEGER PRIMARY KEY,
      review_session_id INTEGER NOT NULL REFERENCES review_sessions(id),
      shot_code TEXT NOT NULL,
      response_text TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (review_session_id, shot_code)
    );

    CREATE TABLE IF NOT EXISTS schedule_imports (
      id INTEGER PRIMARY KEY,
      file_name TEXT NOT NULL,
      imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS schedule_items (
      id INTEGER PRIMARY KEY,
      import_id INTEGER NOT NULL REFERENCES schedule_imports(id),
      episode TEXT NOT NULL,
      department TEXT NOT NULL,
      milestone TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('delivery', 'notes')),
      due_date TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS schedule_changes (
      id INTEGER PRIMARY KEY,
      import_id INTEGER NOT NULL REFERENCES schedule_imports(id),
      episode TEXT NOT NULL,
      department TEXT NOT NULL,
      milestone TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('delivery', 'notes')),
      change_type TEXT NOT NULL CHECK (change_type IN ('moved', 'added', 'removed')),
      old_date TEXT,
      new_date TEXT,
      seen_at TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    -- Kept separate from schedule_items (which is replaced wholesale on
    -- every import) so a "delivered"/"notes in" mark survives a re-import,
    -- keyed by the same identity schedule_changes uses.
    CREATE TABLE IF NOT EXISTS schedule_done (
      episode TEXT NOT NULL,
      department TEXT NOT NULL,
      milestone TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('delivery', 'notes')),
      done_at TEXT NOT NULL,
      PRIMARY KEY (episode, department, milestone, type)
    );

    -- Calls set up from the dashboard's "Set up call" dialog (currently
    -- always type 'notes_review'). One row per deadline — editing re-saves
    -- the same row instead of creating a duplicate. start/end are local
    -- wall-clock datetimes ("YYYY-MM-DDTHH:MM:SS"), not UTC — they're only
    -- converted to UTC when building the .ics file or Google Calendar link.
    CREATE TABLE IF NOT EXISTS meetings (
      type TEXT NOT NULL,
      episode TEXT NOT NULL,
      department TEXT NOT NULL,
      milestone TEXT NOT NULL,
      title TEXT NOT NULL,
      "start" TEXT NOT NULL,
      "end" TEXT NOT NULL,
      attendees TEXT NOT NULL,
      agenda TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (type, episode, department, milestone)
    );

    -- AI-identified follow-ups for a session pass (Sprint 3, Story 7b) —
    -- an exception beyond the normal "add notes to Flow" / "department
    -- fixes its own notes" work. shots and note_ids are JSON arrays.
    -- Re-running "Prepare follow-ups" deletes every not-yet-done row for
    -- the session and inserts the new set, same as flags' re-run.
    CREATE TABLE IF NOT EXISTS followups (
      id INTEGER PRIMARY KEY,
      review_session_id INTEGER NOT NULL REFERENCES review_sessions(id),
      owner TEXT NOT NULL,
      action TEXT NOT NULL,
      shots TEXT NOT NULL,
      note_ids TEXT NOT NULL,
      reason TEXT NOT NULL,
      confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium')),
      done_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- Dashboard "Your to-do list" dismissals (Sprint 3, Story 6) — a
    -- coordinator saying "handled outside the app, stop showing me this."
    -- Identity is (kind, episode, department, milestone, due_date): kind
    -- distinguishes which to-do item type this is (see
    -- lib/todoList.js's dismissalIdentity), and due_date is only set for
    -- kinds tied to a real schedule deadline — empty string otherwise —
    -- so the dismissal naturally lapses when that deadline moves (a
    -- schedule re-import gives it a new due_date) without ever matching
    -- NULL against NULL, which SQLite's PRIMARY KEY uniqueness wouldn't
    -- treat as a collision.
    CREATE TABLE IF NOT EXISTS todo_dismissals (
      kind TEXT NOT NULL,
      episode TEXT NOT NULL,
      department TEXT NOT NULL,
      milestone TEXT NOT NULL,
      due_date TEXT NOT NULL DEFAULT '',
      dismissed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (kind, episode, department, milestone, due_date)
    );
  `);

  // One-time migration: review_sessions gained flags_prepared_at. Adding a
  // nullable column is safe to run repeatedly, but only actually run the
  // ALTER on a database that predates this column.
  const reviewSessionsColumns = db.prepare("PRAGMA table_info(review_sessions)").all();
  const hasFlagsPreparedAt = reviewSessionsColumns.some(
    (column) => column.name === "flags_prepared_at"
  );
  if (!hasFlagsPreparedAt) {
    db.exec("ALTER TABLE review_sessions ADD COLUMN flags_prepared_at TEXT");
  }

  // One-time migration: review_sessions gained notes_changed_at (Task 6),
  // touched whenever a note is added, edited, moved, or deleted.
  const hasNotesChangedAt = reviewSessionsColumns.some(
    (column) => column.name === "notes_changed_at"
  );
  if (!hasNotesChangedAt) {
    db.exec("ALTER TABLE review_sessions ADD COLUMN notes_changed_at TEXT");
  }

  // One-time migration: review_sessions gained milestone (Sprint 3, Story
  // 7a) — the actual schedule milestone a session reviews ("Blocking",
  // "Pass 2", ...), replacing pass_number as the source of truth. Existing
  // rows start NULL; backfilling them to a real value is a separate,
  // explicitly-reviewed data change, not part of this schema migration.
  const hasMilestone = reviewSessionsColumns.some((column) => column.name === "milestone");
  if (!hasMilestone) {
    db.exec("ALTER TABLE review_sessions ADD COLUMN milestone TEXT");
  }

  // One-time migration: review_sessions gained reviewed_at (Sprint 3,
  // Story 7b) — an explicit "mark reviewed" a coordinator can set (and
  // undo) independent of whether any note has a response yet.
  const hasReviewedAt = reviewSessionsColumns.some((column) => column.name === "reviewed_at");
  if (!hasReviewedAt) {
    db.exec("ALTER TABLE review_sessions ADD COLUMN reviewed_at TEXT");
  }

  // One-time migration: review_sessions gained flow_added_at (plain-code
  // "add notes to Flow" follow-up, undoable), followups_prepared_at (AI
  // follow-ups' prepared_at, mirroring flags_prepared_at), and
  // responses_changed_at (touched on every response save, mirroring
  // notes_changed_at — lets the follow-ups UI warn when responses have
  // changed since they were prepared, same as flags' warning).
  const hasFlowAddedAt = reviewSessionsColumns.some((column) => column.name === "flow_added_at");
  if (!hasFlowAddedAt) {
    db.exec("ALTER TABLE review_sessions ADD COLUMN flow_added_at TEXT");
  }
  const hasFollowupsPreparedAt = reviewSessionsColumns.some(
    (column) => column.name === "followups_prepared_at"
  );
  if (!hasFollowupsPreparedAt) {
    db.exec("ALTER TABLE review_sessions ADD COLUMN followups_prepared_at TEXT");
  }
  const hasResponsesChangedAt = reviewSessionsColumns.some(
    (column) => column.name === "responses_changed_at"
  );
  if (!hasResponsesChangedAt) {
    db.exec("ALTER TABLE review_sessions ADD COLUMN responses_changed_at TEXT");
  }

  // One-time migration: followups gained dismissed_at (Sprint 3, Story 6) —
  // the "Not needed" state every AI suggestion gets alongside "Done". A
  // follow-up is "open" (shows on the Dashboard) only while both done_at
  // and dismissed_at are NULL; either one set moves it off the Dashboard
  // while it stays visible (and undoable) on the session page.
  const followupsColumns = db.prepare("PRAGMA table_info(followups)").all();
  const hasDismissedAt = followupsColumns.some((column) => column.name === "dismissed_at");
  if (!hasDismissedAt) {
    db.exec("ALTER TABLE followups ADD COLUMN dismissed_at TEXT");
  }

  // One-time migration: schedule_items gained sort_order (the row's
  // position in the sheet, so the schedule grid can show rows in sheet
  // order). Imports made before this column existed keep sort_order 0 —
  // they're never displayed directly, only diffed against, and sort_order
  // isn't part of that comparison.
  const scheduleItemsColumns = db.prepare("PRAGMA table_info(schedule_items)").all();
  const hasSortOrder = scheduleItemsColumns.some((column) => column.name === "sort_order");
  if (!hasSortOrder) {
    db.exec("ALTER TABLE schedule_items ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0");
  }

  return db;
}

export function getConnectionTestMessage() {
  const row = getDb()
    .prepare("SELECT message FROM connection_test ORDER BY id LIMIT 1")
    .get();

  return row?.message ?? null;
}

function ensureDefaultNotesTemplate(database) {
  const existing = database
    .prepare("SELECT id FROM notes_templates WHERE is_default = 1 LIMIT 1")
    .get();

  if (existing) return existing.id;

  const result = database
    .prepare(
      "INSERT INTO notes_templates (name, file_path, is_default) VALUES (?, ?, 1)"
    )
    .run("Default", "(none)");

  return Number(result.lastInsertRowid);
}

export function getShotCount(showCode, episodeCode) {
  const { count } = getDb()
    .prepare(
      "SELECT COUNT(*) AS count FROM shots WHERE show_code = ? AND episode_code = ?"
    )
    .get(showCode, episodeCode);

  return count;
}

export function getExistingShotCodes(showCode, episodeCode) {
  const rows = getDb()
    .prepare(
      "SELECT shot_code FROM shots WHERE show_code = ? AND episode_code = ?"
    )
    .all(showCode, episodeCode);

  return new Set(rows.map((row) => row.shot_code));
}

export function insertShot(showCode, episodeCode, shotCode) {
  getDb()
    .prepare(
      "INSERT INTO shots (show_code, episode_code, shot_code) VALUES (?, ?, ?)"
    )
    .run(showCode, episodeCode, shotCode);
}

// The notes-type milestones a department has in the latest schedule
// import, ordered the way they appear in the sheet (sort_order) — this is
// what the "new session" milestone dropdown offers, and what a session's
// derived pass_number (its 1-indexed position in this list) is based on.
export function getNotesMilestonesForDepartment(department) {
  const latestImport = getLatestScheduleImport();
  if (!latestImport) return [];

  const rows = getDb()
    .prepare(
      `SELECT milestone, MIN(sort_order) AS sort_order
       FROM schedule_items
       WHERE import_id = ? AND department = ? AND type = 'notes'
       GROUP BY milestone
       ORDER BY sort_order ASC, milestone ASC`
    )
    .all(latestImport.id, department);

  return rows.map((row) => row.milestone);
}

// milestone is the source of truth for what a session reviews (e.g.
// "Blocking", "Pass 2") — pass_number is only kept because the session
// page's pass switcher, the AI intake prompt, and the download still use
// an integer; it's derived from milestone's position among that
// department's current notes milestones, not typed by the coordinator.
export function findOrCreateReviewSession({
  showCode,
  episodeCode,
  department,
  milestone,
}) {
  const database = getDb();

  const existing = database
    .prepare(
      `SELECT id FROM review_sessions
       WHERE show_code = ? AND episode_code = ? AND department = ? AND milestone = ?
       LIMIT 1`
    )
    .get(showCode, episodeCode, department, milestone);

  if (existing) {
    return { id: existing.id, created: false };
  }

  const passNumber = getNotesMilestonesForDepartment(department).indexOf(milestone) + 1;
  const notesTemplateId = ensureDefaultNotesTemplate(database);

  const result = database
    .prepare(
      `INSERT INTO review_sessions (show_code, episode_code, department, pass_number, milestone, notes_template_id)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(showCode, episodeCode, department, passNumber, milestone, notesTemplateId);

  return { id: Number(result.lastInsertRowid), created: true };
}

export function getReviewSessionById(id) {
  const row = getDb()
    .prepare("SELECT * FROM review_sessions WHERE id = ?")
    .get(id);

  // node:sqlite rows have a null prototype; spread into a plain object so
  // they can cross the Server Component -> Client Component boundary.
  return row ? { ...row } : null;
}

export function getShotsForEpisode(showCode, episodeCode) {
  const rows = getDb()
    .prepare(
      "SELECT shot_code FROM shots WHERE show_code = ? AND episode_code = ? ORDER BY shot_code ASC"
    )
    .all(showCode, episodeCode);

  return rows.map((row) => row.shot_code);
}

export function insertNote({
  reviewSessionId,
  shotCode,
  noteSource,
  noteText,
  matchConfidence,
  matchReason,
}) {
  const result = getDb()
    .prepare(
      `INSERT INTO notes (review_session_id, shot_code, note_source, note_text, match_confidence, match_reason)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      reviewSessionId,
      shotCode ?? null,
      noteSource,
      noteText,
      matchConfidence,
      matchReason ?? null
    );

  return Number(result.lastInsertRowid);
}

export function getNotesForSession(reviewSessionId) {
  const rows = getDb()
    .prepare(
      `SELECT id, shot_code, note_source, note_text, match_confidence, match_reason, response, created_at
       FROM notes WHERE review_session_id = ? ORDER BY id ASC`
    )
    .all(reviewSessionId);

  return rows.map((row) => ({ ...row }));
}

// Flags reference notes with no cascade delete, so a note's flags must be
// removed first or the delete below violates the foreign key constraint.
export function deleteNote(reviewSessionId, noteId) {
  const database = getDb();

  database.exec("BEGIN");
  try {
    database.prepare("DELETE FROM flags WHERE note_id = ?").run(noteId);
    const result = database
      .prepare("DELETE FROM notes WHERE id = ? AND review_session_id = ?")
      .run(noteId, reviewSessionId);
    database.exec("COMMIT");
    return result.changes > 0;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function updateNoteText(reviewSessionId, noteId, noteText) {
  const result = getDb()
    .prepare("UPDATE notes SET note_text = ? WHERE id = ? AND review_session_id = ?")
    .run(noteText, noteId, reviewSessionId);

  return result.changes > 0;
}

export function moveNoteShot(reviewSessionId, noteId, shotCode) {
  const result = getDb()
    .prepare("UPDATE notes SET shot_code = ? WHERE id = ? AND review_session_id = ?")
    .run(shotCode, noteId, reviewSessionId);

  return result.changes > 0;
}

// Marks a session's notes as changed just now — called after any add, edit,
// move, or delete — so the UI can tell when flags were prepared before the
// notes they cover last changed. Returns the stored timestamp.
export function touchNotesChanged(reviewSessionId) {
  const database = getDb();

  database
    .prepare("UPDATE review_sessions SET notes_changed_at = CURRENT_TIMESTAMP WHERE id = ?")
    .run(reviewSessionId);

  return database
    .prepare("SELECT notes_changed_at FROM review_sessions WHERE id = ?")
    .get(reviewSessionId).notes_changed_at;
}

// Marks a session's responses as changed just now — called after every
// response save — so the UI can tell when follow-ups were prepared
// before the responses they cover last changed, same as notes_changed_at
// does for flags.
export function touchResponsesChanged(reviewSessionId) {
  const database = getDb();

  database
    .prepare("UPDATE review_sessions SET responses_changed_at = CURRENT_TIMESTAMP WHERE id = ?")
    .run(reviewSessionId);

  return database
    .prepare("SELECT responses_changed_at FROM review_sessions WHERE id = ?")
    .get(reviewSessionId).responses_changed_at;
}

export function getResponsesForSession(reviewSessionId) {
  const rows = getDb()
    .prepare(
      "SELECT shot_code, response_text, updated_at FROM shot_responses WHERE review_session_id = ?"
    )
    .all(reviewSessionId);

  return rows.map((row) => ({ ...row }));
}

// Saving an empty (or whitespace-only) response deletes the row instead.
// Returns the new updated_at, or null when the response was deleted.
export function upsertShotResponse(reviewSessionId, shotCode, responseText) {
  const database = getDb();

  if (responseText.trim() === "") {
    database
      .prepare("DELETE FROM shot_responses WHERE review_session_id = ? AND shot_code = ?")
      .run(reviewSessionId, shotCode);
    return null;
  }

  database
    .prepare(
      `INSERT INTO shot_responses (review_session_id, shot_code, response_text, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT (review_session_id, shot_code)
       DO UPDATE SET response_text = excluded.response_text, updated_at = excluded.updated_at`
    )
    .run(reviewSessionId, shotCode, responseText);

  return database
    .prepare(
      "SELECT updated_at FROM shot_responses WHERE review_session_id = ? AND shot_code = ?"
    )
    .get(reviewSessionId, shotCode).updated_at;
}

// Looks up an existing session without creating one — used to find the
// previous pass for the flags step, and (from the Dashboard) the session
// matching a schedule notes deadline.
export function findReviewSession({ showCode, episodeCode, department, milestone }) {
  const row = getDb()
    .prepare(
      `SELECT * FROM review_sessions
       WHERE show_code = ? AND episode_code = ? AND department = ? AND milestone = ?
       LIMIT 1`
    )
    .get(showCode, episodeCode, department, milestone);

  return row ? { ...row } : null;
}

export function getFlagsForSession(reviewSessionId) {
  const rows = getDb()
    .prepare(
      `SELECT flags.id, flags.note_id, flags.flag_type, flags.flag_detail,
              flags.confidence, flags.is_edited
       FROM flags
       JOIN notes ON notes.id = flags.note_id
       WHERE notes.review_session_id = ?
       ORDER BY flags.id ASC`
    )
    .all(reviewSessionId);

  return rows.map((row) => ({ ...row }));
}

export function insertFlag({ noteId, flagType, flagDetail, confidence }) {
  const result = getDb()
    .prepare(
      `INSERT INTO flags (note_id, flag_type, flag_detail, confidence)
       VALUES (?, ?, ?, ?)`
    )
    .run(noteId, flagType, flagDetail, confidence);

  return Number(result.lastInsertRowid);
}

// Clears every non-edited flag for this session's notes, leaving
// coordinator-edited (is_edited = 1) flags untouched.
export function deleteNonEditedFlagsForSession(reviewSessionId) {
  getDb()
    .prepare(
      `DELETE FROM flags WHERE is_edited = 0 AND note_id IN (
         SELECT id FROM notes WHERE review_session_id = ?
       )`
    )
    .run(reviewSessionId);
}

// Sets flags_prepared_at to now — called once the flags call succeeds.
// Returns the stored timestamp so the caller can show it immediately.
export function markFlagsPreparedNow(reviewSessionId) {
  getDb()
    .prepare(
      "UPDATE review_sessions SET flags_prepared_at = CURRENT_TIMESTAMP WHERE id = ?"
    )
    .run(reviewSessionId);

  return getDb()
    .prepare("SELECT flags_prepared_at FROM review_sessions WHERE id = ?")
    .get(reviewSessionId).flags_prepared_at;
}

// Sets (or, with isReviewed false, clears) reviewed_at — an explicit
// "mark reviewed" independent of whether a response exists yet. Returns
// the stored value so the caller can show it immediately.
export function setSessionReviewed(reviewSessionId, isReviewed) {
  const database = getDb();

  if (isReviewed) {
    database
      .prepare("UPDATE review_sessions SET reviewed_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(reviewSessionId);
  } else {
    database
      .prepare("UPDATE review_sessions SET reviewed_at = NULL WHERE id = ?")
      .run(reviewSessionId);
  }

  return database
    .prepare("SELECT reviewed_at FROM review_sessions WHERE id = ?")
    .get(reviewSessionId).reviewed_at;
}

// Sets (or, with isAdded false, clears) flow_added_at — the plain-code
// "add notes to Flow" follow-up every reviewed pass gets, independent of
// the AI follow-ups below. Returns the stored value.
export function setSessionFlowAdded(reviewSessionId, isAdded) {
  const database = getDb();

  if (isAdded) {
    database
      .prepare("UPDATE review_sessions SET flow_added_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(reviewSessionId);
  } else {
    database
      .prepare("UPDATE review_sessions SET flow_added_at = NULL WHERE id = ?")
      .run(reviewSessionId);
  }

  return database
    .prepare("SELECT flow_added_at FROM review_sessions WHERE id = ?")
    .get(reviewSessionId).flow_added_at;
}

// Sets followups_prepared_at to now — called once "Prepare follow-ups"
// succeeds. Returns the stored timestamp so the caller can show it
// immediately.
export function markFollowupsPreparedNow(reviewSessionId) {
  getDb()
    .prepare("UPDATE review_sessions SET followups_prepared_at = CURRENT_TIMESTAMP WHERE id = ?")
    .run(reviewSessionId);

  return getDb()
    .prepare("SELECT followups_prepared_at FROM review_sessions WHERE id = ?")
    .get(reviewSessionId).followups_prepared_at;
}

export function getFollowupsForSession(reviewSessionId) {
  const rows = getDb()
    .prepare("SELECT * FROM followups WHERE review_session_id = ? ORDER BY id ASC")
    .all(reviewSessionId);

  return rows.map((row) => ({
    ...row,
    shots: JSON.parse(row.shots),
    note_ids: JSON.parse(row.note_ids),
  }));
}

// Replaces every not-yet-done follow-up for this session with the given
// set — a done follow-up is a coordinator's durable record that a fresh
// "Prepare follow-ups" run should never erase, same as flags keeps
// coordinator-edited ones. Returns the session's full, current list.
export function replaceFollowupsForSession(reviewSessionId, followups) {
  const database = getDb();

  database.exec("BEGIN");
  try {
    database
      .prepare("DELETE FROM followups WHERE review_session_id = ? AND done_at IS NULL")
      .run(reviewSessionId);

    const insert = database.prepare(
      `INSERT INTO followups (review_session_id, owner, action, shots, note_ids, reason, confidence)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const followup of followups) {
      insert.run(
        reviewSessionId,
        followup.owner,
        followup.action,
        JSON.stringify(followup.shots),
        JSON.stringify(followup.noteIds),
        followup.reason,
        followup.confidence
      );
    }

    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }

  return getFollowupsForSession(reviewSessionId);
}

// Toggles one follow-up's done_at, scoped to its session so a stray id
// from elsewhere can't touch the wrong row. Marking done clears any
// dismissal — a follow-up is only ever open, done, or not-needed, never
// both of the latter two at once. Returns the stored value.
export function setFollowupDone(reviewSessionId, followupId, isDone) {
  const database = getDb();

  if (isDone) {
    database
      .prepare(
        "UPDATE followups SET done_at = CURRENT_TIMESTAMP, dismissed_at = NULL WHERE id = ? AND review_session_id = ?"
      )
      .run(followupId, reviewSessionId);
  } else {
    database
      .prepare("UPDATE followups SET done_at = NULL WHERE id = ? AND review_session_id = ?")
      .run(followupId, reviewSessionId);
  }

  return database
    .prepare("SELECT done_at FROM followups WHERE id = ? AND review_session_id = ?")
    .get(followupId, reviewSessionId)?.done_at;
}

// Toggles one follow-up's "Not needed" dismissal — the other half of
// setFollowupDone's open/done/not-needed tri-state. Returns the stored
// value.
export function setFollowupDismissed(reviewSessionId, followupId, isDismissed) {
  const database = getDb();

  if (isDismissed) {
    database
      .prepare(
        "UPDATE followups SET dismissed_at = CURRENT_TIMESTAMP, done_at = NULL WHERE id = ? AND review_session_id = ?"
      )
      .run(followupId, reviewSessionId);
  } else {
    database
      .prepare("UPDATE followups SET dismissed_at = NULL WHERE id = ? AND review_session_id = ?")
      .run(followupId, reviewSessionId);
  }

  return database
    .prepare("SELECT dismissed_at FROM followups WHERE id = ? AND review_session_id = ?")
    .get(followupId, reviewSessionId)?.dismissed_at;
}

// Every session with its note/flag counts and last-updated time, for the
// home page list. Grouping/sorting by episode happens in the caller.
export function getAllSessionsSummary() {
  const rows = getDb()
    .prepare(
      `SELECT
         rs.id,
         rs.show_code,
         rs.episode_code,
         rs.department,
         rs.pass_number,
         rs.milestone,
         rs.created_at,
         rs.flags_prepared_at,
         rs.reviewed_at,
         rs.flow_added_at,
         rs.followups_prepared_at,
         rs.responses_changed_at,
         COUNT(DISTINCT n.id) AS note_count,
         COUNT(DISTINCT f.id) AS flag_count,
         MAX(n.created_at) AS latest_note_at
       FROM review_sessions rs
       LEFT JOIN notes n ON n.review_session_id = rs.id
       LEFT JOIN flags f ON f.note_id = n.id
       GROUP BY rs.id`
    )
    .all();

  return rows.map((row) => {
    const lastUpdated = [row.created_at, row.latest_note_at, row.flags_prepared_at]
      .filter(Boolean)
      .sort()
      .at(-1);

    return { ...row, last_updated: lastUpdated };
  });
}

// Other passes of the same episode + department, for the pass switcher.
export function getSessionsForEpisodeDepartment(showCode, episodeCode, department) {
  const rows = getDb()
    .prepare(
      `SELECT id, pass_number, milestone FROM review_sessions
       WHERE show_code = ? AND episode_code = ? AND department = ?
       ORDER BY pass_number ASC`
    )
    .all(showCode, episodeCode, department);

  return rows.map((row) => ({ ...row }));
}

// Saves a full, already-validated master schedule import — the import row,
// every item, and the changes computed against the previous import (empty
// for the first import) — in one transaction. Every import is kept
// (nothing is ever updated or overwritten), so later work can diff between
// imports. `changes` items use the camelCase shape from scheduleChanges.js.
export function insertScheduleImport(fileName, items, changes = []) {
  const database = getDb();

  database.exec("BEGIN");
  try {
    const result = database
      .prepare("INSERT INTO schedule_imports (file_name) VALUES (?)")
      .run(fileName);
    const importId = Number(result.lastInsertRowid);

    const insertItem = database.prepare(
      `INSERT INTO schedule_items (import_id, episode, department, milestone, type, due_date, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of items) {
      insertItem.run(
        importId,
        item.episode,
        item.department,
        item.milestone,
        item.type,
        item.dueDate,
        item.sortOrder ?? 0
      );
    }

    const insertChange = database.prepare(
      `INSERT INTO schedule_changes
         (import_id, episode, department, milestone, type, change_type, old_date, new_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const change of changes) {
      insertChange.run(
        importId,
        change.episode,
        change.department,
        change.milestone,
        change.type,
        change.changeType,
        change.oldDate,
        change.newDate
      );
    }

    database.exec("COMMIT");
    return importId;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function getLatestScheduleImport() {
  const row = getDb()
    .prepare("SELECT * FROM schedule_imports ORDER BY id DESC LIMIT 1")
    .get();

  return row ? { ...row } : null;
}

// The import right before the given one, if any — used to tell a first-ever
// import (nothing to compare) apart from a later one with zero changes.
export function getPreviousScheduleImport(beforeImportId) {
  const row = getDb()
    .prepare("SELECT * FROM schedule_imports WHERE id < ? ORDER BY id DESC LIMIT 1")
    .get(beforeImportId);

  return row ? { ...row } : null;
}

export function getScheduleItemsForImport(importId) {
  const rows = getDb()
    .prepare(
      `SELECT episode, department, milestone, type, due_date, sort_order
       FROM schedule_items WHERE import_id = ?
       ORDER BY due_date ASC, episode ASC, department ASC`
    )
    .all(importId);

  return rows.map((row) => ({ ...row }));
}

export function getScheduleChangesForImport(importId) {
  const rows = getDb()
    .prepare("SELECT * FROM schedule_changes WHERE import_id = ? ORDER BY id ASC")
    .all(importId);

  return rows.map((row) => ({ ...row }));
}

export function getUnseenScheduleChanges() {
  const rows = getDb()
    .prepare("SELECT * FROM schedule_changes WHERE seen_at IS NULL ORDER BY id ASC")
    .all();

  return rows.map((row) => ({ ...row }));
}

export function markScheduleChangesSeen(ids) {
  const database = getDb();
  const stmt = database.prepare("UPDATE schedule_changes SET seen_at = CURRENT_TIMESTAMP WHERE id = ?");

  database.exec("BEGIN");
  try {
    for (const id of ids) stmt.run(id);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function markAllScheduleChangesSeen() {
  getDb()
    .prepare("UPDATE schedule_changes SET seen_at = CURRENT_TIMESTAMP WHERE seen_at IS NULL")
    .run();
}

export function getSetting(key) {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : null;
}

export function setSetting(key, value) {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    )
    .run(key, value);
}

export function deleteSetting(key) {
  getDb().prepare("DELETE FROM settings WHERE key = ?").run(key);
}

// Every deadline currently marked done, keyed by episode+department+
// milestone+type — the same identity schedule_changes uses, so a mark
// survives a re-import even though schedule_items is replaced wholesale.
export function getScheduleDoneMap() {
  const rows = getDb().prepare("SELECT * FROM schedule_done").all();
  return rows.map((row) => ({ ...row }));
}

export function setScheduleDone({ episode, department, milestone, type }, isDone) {
  const database = getDb();

  if (isDone) {
    const now = getNowString();
    database
      .prepare(
        `INSERT INTO schedule_done (episode, department, milestone, type, done_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(episode, department, milestone, type)
         DO UPDATE SET done_at = excluded.done_at`
      )
      .run(episode, department, milestone, type, now);
  } else {
    database
      .prepare(
        `DELETE FROM schedule_done
         WHERE episode = ? AND department = ? AND milestone = ? AND type = ?`
      )
      .run(episode, department, milestone, type);
  }
}

// If a notes deadline exists in the latest import for this exact
// episode+department+milestone, marks it done (done_at = now, the moment
// notes arrived) and returns true. Does nothing — never creates a
// schedule_done row — when no matching deadline exists. Used right after
// the first note is saved to a session's pass (Sprint 3, Story 7a).
export function markScheduleNotesInIfExists({ episode, department, milestone }) {
  const latestImport = getLatestScheduleImport();
  if (!latestImport || !milestone) return false;

  const exists = getDb()
    .prepare(
      `SELECT 1 FROM schedule_items
       WHERE import_id = ? AND episode = ? AND department = ? AND milestone = ? AND type = 'notes'
       LIMIT 1`
    )
    .get(latestImport.id, episode, department, milestone);

  if (!exists) return false;

  setScheduleDone({ episode, department, milestone, type: "notes" }, true);
  return true;
}

export function getTodoDismissals() {
  return getDb()
    .prepare("SELECT * FROM todo_dismissals")
    .all()
    .map((row) => ({ ...row }));
}

// Dismisses (or, with isDismissed false, restores) one to-do item. See
// the todo_dismissals table comment for what the identity fields mean.
export function setTodoDismissed({ kind, episode, department, milestone, dueDate }, isDismissed) {
  const database = getDb();
  const dueDateKey = dueDate ?? "";

  if (isDismissed) {
    database
      .prepare(
        `INSERT INTO todo_dismissals (kind, episode, department, milestone, due_date, dismissed_at)
         VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(kind, episode, department, milestone, due_date)
         DO UPDATE SET dismissed_at = excluded.dismissed_at`
      )
      .run(kind, episode, department, milestone, dueDateKey);
  } else {
    database
      .prepare(
        "DELETE FROM todo_dismissals WHERE kind = ? AND episode = ? AND department = ? AND milestone = ? AND due_date = ?"
      )
      .run(kind, episode, department, milestone, dueDateKey);
  }
}

// Marks every given key done in one transaction — used by "Mark everything
// before <today> as done".
export function bulkMarkScheduleDone(keys) {
  const database = getDb();
  const now = getNowString();
  const stmt = database.prepare(
    `INSERT INTO schedule_done (episode, department, milestone, type, done_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(episode, department, milestone, type)
     DO UPDATE SET done_at = excluded.done_at`
  );

  database.exec("BEGIN");
  try {
    for (const key of keys) {
      stmt.run(key.episode, key.department, key.milestone, key.type, now);
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

// Every call set up from the dashboard, attendees parsed back into an
// array. One row per type+episode+department+milestone.
export function getMeetingsMap() {
  const rows = getDb().prepare("SELECT * FROM meetings").all();
  return rows.map((row) => ({ ...row, attendees: JSON.parse(row.attendees) }));
}

// Creates or updates the single meeting for this deadline — editing a
// saved call re-runs this with the same key, so it's never duplicated.
// created_at is left untouched on update (set only by the initial insert).
export function upsertMeeting({ type, episode, department, milestone, title, start, end, attendees, agenda }) {
  getDb()
    .prepare(
      `INSERT INTO meetings (type, episode, department, milestone, title, "start", "end", attendees, agenda)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(type, episode, department, milestone)
       DO UPDATE SET
         title = excluded.title,
         "start" = excluded."start",
         "end" = excluded."end",
         attendees = excluded.attendees,
         agenda = excluded.agenda`
    )
    .run(type, episode, department, milestone, title, start, end, JSON.stringify(attendees), agenda);

  return getMeetingsMap();
}
