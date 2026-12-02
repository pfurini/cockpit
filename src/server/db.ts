import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Every event the app records, named once. The server writes them and `bun run stats` reads them,
// so both import this list instead of typing the strings. Add your product's events here.
export const EVENT_TYPES = ["opened"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

// One SQLite file holds the app's data. Tables are created here, and schema changes
// are additive: add a table or a column, never drop or rename one.
export function openDb(path: string): Database {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(`CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    at TEXT NOT NULL
  );`);
  db.exec(`CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    completed_at TEXT
  );`);
  return db;
}

export function recordEvent(db: Database, type: EventType, at = new Date()): void {
  db.query("INSERT INTO events (type, at) VALUES (?, ?)").run(type, at.toISOString());
}

/** How many events of each type were recorded. Types with none still appear, with 0. */
export function countEvents(db: Database): Record<EventType, number> {
  const counts = Object.fromEntries(EVENT_TYPES.map((t) => [t, 0])) as Record<EventType, number>;
  const rows = db.query("SELECT type, COUNT(*) AS n FROM events GROUP BY type").all() as { type: string; n: number }[];
  for (const row of rows) {
    if ((EVENT_TYPES as readonly string[]).includes(row.type)) counts[row.type as EventType] = row.n;
  }
  return counts;
}

/** A task as the API returns it. The web UI imports this type, so the shape is defined once. */
export type Task = {
  id: number;
  text: string;
  done: boolean;
  position: number;
  createdAt: string;
  completedAt: string | null;
};

type TaskRow = { id: number; text: string; done: number; position: number; created_at: string; completed_at: string | null };

function toTask(row: TaskRow): Task {
  return {
    id: Number(row.id),
    text: row.text,
    done: row.done === 1,
    position: Number(row.position),
    createdAt: row.created_at,
    completedAt: row.completed_at,
  };
}

function getTask(db: Database, id: number): Task | null {
  const row = db.query("SELECT * FROM tasks WHERE id = ?").get(id) as TaskRow | null;
  return row ? toTask(row) : null;
}

/** Every task, open and completed, in list order. */
export function listTasks(db: Database): Task[] {
  return (db.query("SELECT * FROM tasks ORDER BY position, id").all() as TaskRow[]).map(toTask);
}

/** Adds a task at the end of the list. `text` is already validated by the caller. */
export function addTask(db: Database, text: string, at = new Date()): Task {
  const result = db
    .query("INSERT INTO tasks (text, position, created_at) VALUES (?, COALESCE((SELECT MAX(position) FROM tasks), 0) + 1, ?)")
    .run(text, at.toISOString());
  return getTask(db, Number(result.lastInsertRowid))!;
}

/**
 * Marks a task done. Completing it again changes nothing and keeps the first completed time,
 * so a retry never rewrites data. Returns null when there is no such task.
 */
export function completeTask(db: Database, id: number, at = new Date()): Task | null {
  db.query("UPDATE tasks SET done = 1, completed_at = ? WHERE id = ? AND done = 0").run(at.toISOString(), id);
  return getTask(db, id);
}
