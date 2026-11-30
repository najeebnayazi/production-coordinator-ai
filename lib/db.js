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

  return db;
}

export function getConnectionTestMessage() {
  const row = getDb()
    .prepare("SELECT message FROM connection_test ORDER BY id LIMIT 1")
    .get();

  return row?.message ?? null;
}
