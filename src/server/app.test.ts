import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { createApp } from "./app";
import { addTask, completeTask, countEvents, listTasks, openDb, recordEvent } from "./db";

let dir: string;
let db: Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "app-test-"));
  db = openDb(join(dir, "app.db"));
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
});

test("health answers ok", async () => {
  const res = await createApp(db).request("/health");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});

test("events are counted by type, with zeros for types not seen", async () => {
  expect(await (await createApp(db).request("/api/events/count")).json()).toEqual({ opened: 0 });
  recordEvent(db, "opened");
  recordEvent(db, "opened");
  expect(await (await createApp(db).request("/api/events/count")).json()).toEqual({ opened: 2 });
});

test("each page open is recorded as an opened event", async () => {
  expect(countEvents(db).opened).toBe(0);
  const res = await createApp(db).request("/api/opens", { method: "POST" });
  expect(res.status).toBe(204);
  expect(countEvents(db).opened).toBe(1);
});

function stats(dataDir: string): string[] {
  const p = Bun.spawnSync(["bun", "scripts/stats.ts"], { env: { ...process.env, DATA_DIR: dataDir }, stdout: "pipe" });
  return p.stdout.toString().trim().split(/\r?\n/);
}

test("stats prints both lines with 0/7 when there is no database at all", () => {
  const empty = mkdtempSync(join(tmpdir(), "stats-test-"));
  try {
    expect(stats(empty)).toEqual(["mornings_opened_last_7_days: 0/7", "stale_reviews_over_24h: n/a"]);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

test("stats counts a recorded morning open", () => {
  const t = new Date();
  recordEvent(db, "opened", new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1, 9)); // yesterday 09:00, always in the window
  db.close(); // let the script read the file on its own; afterEach closes the reopened handle
  try {
    expect(stats(dir)).toEqual(["mornings_opened_last_7_days: 1/7", "stale_reviews_over_24h: n/a"]);
  } finally {
    db = openDb(join(dir, "app.db"));
  }
});

function postTask(text: unknown) {
  return createApp(db).request("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

function complete(id: number | string) {
  return createApp(db).request(`/api/tasks/${id}/complete`, { method: "POST" });
}

test("tasks start empty, and added tasks are listed in order", async () => {
  expect(await (await createApp(db).request("/api/tasks")).json()).toEqual([]);

  const first = await postTask("  Buy milk  ");
  expect(first.status).toBe(201);
  const a = await first.json();
  expect(a).toMatchObject({ text: "Buy milk", done: false, completedAt: null });
  const b = await (await postTask("Call Ana")).json();
  expect(b.position).toBeGreaterThan(a.position);

  const list = await (await createApp(db).request("/api/tasks")).json();
  expect(list.map((t: { text: string }) => t.text)).toEqual(["Buy milk", "Call Ana"]);
});

test("a task without text is refused and nothing is stored", async () => {
  for (const text of ["", "   ", undefined, 42]) {
    const res = await postTask(text);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Task text is required");
  }
  const notJson = await createApp(db).request("/api/tasks", { method: "POST", body: "not json" });
  expect(notJson.status).toBe(400);
  expect(await (await createApp(db).request("/api/tasks")).json()).toEqual([]);
});

test("completing a task through the API marks it done", async () => {
  const task = await (await postTask("Write report")).json();
  const res = await complete(task.id);
  expect(res.status).toBe(200);
  const done = await res.json();
  expect(done).toMatchObject({ id: task.id, done: true });
  expect(typeof done.completedAt).toBe("string");
});

test("completing a task again keeps the first completed time", () => {
  const task = addTask(db, "Write report");
  const first = "2026-01-01T09:00:00.000Z";
  expect(completeTask(db, task.id, new Date(first))?.completedAt).toBe(first);
  expect(completeTask(db, task.id, new Date("2026-01-02T09:00:00.000Z"))?.completedAt).toBe(first);
  expect(listTasks(db)[0]?.completedAt).toBe(first);
});

test("completing an unknown or malformed id is refused", async () => {
  expect((await complete(999)).status).toBe(404);
  expect((await complete("abc")).status).toBe(400);
  expect((await complete(0)).status).toBe(400);
});

test("open and completed tasks survive closing and reopening the database", async () => {
  const open = await (await postTask("Still open")).json();
  const finished = await (await postTask("Finished")).json();
  await complete(finished.id);

  db.close();
  db = openDb(join(dir, "app.db")); // afterEach closes this handle

  const list = await (await createApp(db).request("/api/tasks")).json();
  expect(list).toMatchObject([
    { id: open.id, text: "Still open", done: false },
    { id: finished.id, text: "Finished", done: true },
  ]);
});
