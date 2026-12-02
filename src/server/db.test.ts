import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { morningsOpened, openDb, recordEvent } from "./db";

// The rule is about local time, so these tests run in a zone well east of UTC (no DST): there,
// a count taken in UTC instead gets both the 10:00 cutoff and the day boundary wrong.
// Every time is built with the local Date constructor, after the zone is pinned.
let dir: string;
let db: Database;
const at = (daysAgo: number, hour: number, minute = 0) => new Date(2026, 11, 2 - daysAgo, hour, minute);
let now: Date; // 2 December 2026, noon local
const originalTZ = process.env.TZ;

beforeAll(() => {
  process.env.TZ = "Asia/Tokyo";
  now = at(0, 12);
});

afterAll(() => {
  if (originalTZ === undefined) delete process.env.TZ;
  else process.env.TZ = originalTZ;
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "db-test-"));
  db = openDb(join(dir, "app.db"));
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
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
