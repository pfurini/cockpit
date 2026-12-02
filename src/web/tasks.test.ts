import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { createApp } from "../server/app";
import { openDb, type Task } from "../server/db";
import { loadTasks, markComplete, mergeTask, saveTask, type Fetch } from "./tasks";

let dir: string;
let db: Database;
let appFetch: Fetch;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tasks-test-"));
  db = openDb(join(dir, "app.db"));
  appFetch = async (input, init) => createApp(db).request(input, init);
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
});

test("save, complete and load round-trip through the real API", async () => {
  const saved = await saveTask("Buy milk", appFetch);
  if (!saved.ok) throw new Error(saved.error);
  expect(saved.value).toMatchObject({ text: "Buy milk", done: false });

  const completed = await markComplete(saved.value.id, appFetch);
  if (!completed.ok) throw new Error(completed.error);
  expect(completed.value.done).toBe(true);

  expect(await loadTasks(appFetch)).toEqual({ ok: true, value: [completed.value] });
});

test("the server's error message comes back as a failed result", async () => {
  expect(await saveTask("   ", appFetch)).toEqual({ ok: false, error: "Task text is required" });
  const failing: Fetch = async () => Response.json({ error: "boom" }, { status: 500 });
  expect(await saveTask("Buy milk", failing)).toEqual({ ok: false, error: "boom" });
  const bare: Fetch = async () => new Response("Bad gateway", { status: 502 });
  expect(await loadTasks(bare)).toEqual({ ok: false, error: "The server answered with HTTP 502" });
});

test("an unreachable server is a failed result, not a throw", async () => {
  const down: Fetch = async () => {
    throw new TypeError("fetch failed");
  };
  expect(await saveTask("Buy milk", down)).toEqual({ ok: false, error: "Could not reach the server" });
  expect(await markComplete(1, down)).toEqual({ ok: false, error: "Could not reach the server" });
});

function task(id: number, position: number, done = false): Task {
  return { id, text: `t${id}`, done, position, createdAt: "2026-01-01T00:00:00.000Z", completedAt: null };
}

test("mergeTask replaces a task by id and keeps list order", () => {
  const list = [task(1, 1), task(2, 2)];
  expect(mergeTask(list, task(1, 1, true))).toEqual([task(1, 1, true), task(2, 2)]);
  expect(mergeTask(list, task(3, 3))).toEqual([task(1, 1), task(2, 2), task(3, 3)]);
  expect(mergeTask([task(2, 2)], task(1, 1))).toEqual([task(1, 1), task(2, 2)]);
});
