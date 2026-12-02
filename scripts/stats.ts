// `bun run stats`: prints the PRD's bet in its two-line format. A fresh clone with no database
// prints the same lines with 0, and creates nothing. The counting rule lives in `morningsOpened`.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { morningsOpened, openDb } from "../src/server/db";

const path = join(process.env.DATA_DIR ?? "data", "app.db");
let mornings = 0;
if (existsSync(path)) {
  const db = openDb(path);
  mornings = morningsOpened(db);
  db.close();
}
console.log(`mornings_opened_last_7_days: ${mornings}/7`);
console.log("stale_reviews_over_24h: n/a"); // a real count arrives with the GitHub widget (Phase 3)
