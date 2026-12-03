import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export const isVercel = process.env.VERCEL === "1";

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "app.db");

let db = null;

function getDb() {
  if (db) return db;

  fs.mkdirSync(DB_DIR, { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA foreign_keys = ON");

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
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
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
        'director_vs_client', 'unclear', 'budget_risk'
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
  `);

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

export function findOrCreateReviewSession({
  showCode,
  episodeCode,
  department,
  passNumber,
}) {
  const database = getDb();

  const existing = database
    .prepare(
      `SELECT id FROM review_sessions
       WHERE show_code = ? AND episode_code = ? AND department = ? AND pass_number = ?
       LIMIT 1`
    )
    .get(showCode, episodeCode, department, passNumber);

  if (existing) {
    return { id: existing.id, created: false };
  }

  const notesTemplateId = ensureDefaultNotesTemplate(database);

  const result = database
    .prepare(
      `INSERT INTO review_sessions (show_code, episode_code, department, pass_number, notes_template_id)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(showCode, episodeCode, department, passNumber, notesTemplateId);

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

export function updateNoteShot(reviewSessionId, noteId, shotCode) {
  const result = getDb()
    .prepare(
      `UPDATE notes SET shot_code = ?, match_confidence = 'high', match_reason = 'Set by coordinator'
       WHERE id = ? AND review_session_id = ?`
    )
    .run(shotCode, noteId, reviewSessionId);

  return result.changes > 0;
}

export function deleteNote(reviewSessionId, noteId) {
  const result = getDb()
    .prepare("DELETE FROM notes WHERE id = ? AND review_session_id = ?")
    .run(noteId, reviewSessionId);

  return result.changes > 0;
}
