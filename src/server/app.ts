import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import { addTask, completeTask, countEvents, listTasks, recordEvent } from "./db";

// The API. Every route the UI calls lives under /api. /health answers once the app can serve.
export function createApp(db: Database): Hono {
  const app = new Hono();
  app.get("/health", (c) => c.text("ok"));
  app.get("/api/events/count", (c) => c.json(countEvents(db)));

  // Tasks: list, add, mark complete.
  app.get("/api/tasks", (c) => c.json(listTasks(db)));
  app.post("/api/tasks", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const text = typeof body === "object" && body !== null && "text" in body && typeof body.text === "string" ? body.text.trim() : "";
    if (!text) return c.json({ error: "Task text is required" }, 400);
    return c.json(addTask(db, text), 201);
  });
  app.post("/api/tasks/:id/complete", (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id < 1) return c.json({ error: "Task id must be a positive whole number" }, 400);
    const task = completeTask(db, id);
    return task ? c.json(task) : c.json({ error: "Task not found" }, 404);
  });

  // Opens: one per page load, for the bet.
  app.post("/api/opens", (c) => {
    recordEvent(db, "opened");
    return c.body(null, 204);
  });
  return app;
}
