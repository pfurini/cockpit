import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { morningsOpened, openDb, recordEvent } from "./db";

// Every time is built with the local Date constructor, so the tests pass in any CI time zone.
let dir: string;
let db: Database;
const now = new Date(2026, 11, 2, 12, 0); // 2 December 2026, noon local
const at = (daysAgo: number, hour: number, minute = 0) => new Date(2026, 11, 2 - daysAgo, hour, minute);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "db-test-"));
  db = openDb(join(dir, "app.db"));
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
});

test("no opens counts no mornings", () => {
  expect(morningsOpened(db, now)).toBe(0);
});

test("an open counts only before 10:00", () => {
  recordEvent(db, "opened", at(0, 9, 59));
  expect(morningsOpened(db, now)).toBe(1);
});

test("opens at 10:00 or later do not count", () => {
  recordEvent(db, "opened", at(0, 10, 0));
  recordEvent(db, "opened", at(0, 23, 0));
  expect(morningsOpened(db, now)).toBe(0);
});

test("the window is today and the 6 days before it", () => {
  recordEvent(db, "opened", at(6, 9));
  expect(morningsOpened(db, now)).toBe(1);
  recordEvent(db, "opened", at(7, 9));
  expect(morningsOpened(db, now)).toBe(1);
  for (let d = 0; d <= 5; d++) recordEvent(db, "opened", at(d, 9));
  expect(morningsOpened(db, now)).toBe(7);
});

test("several opens on one morning count once", () => {
  recordEvent(db, "opened", at(1, 7));
  recordEvent(db, "opened", at(1, 8));
  recordEvent(db, "opened", at(1, 9, 30));
  expect(morningsOpened(db, now)).toBe(1);
});

test("opening the page before 10:00 counts today", () => {
  recordEvent(db, "opened", at(0, 9));
  expect(morningsOpened(db, at(0, 9, 30))).toBe(1);
});
