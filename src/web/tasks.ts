import type { Task } from "../server/db"; // type only: a value import would pull bun:sqlite into the page

// The browser's side of /api/tasks. Each call returns a result instead of throwing,
// so the widget can show the error and keep what the owner typed.

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

async function call<T>(path: string, init: RequestInit | undefined, fetchFn: Fetch): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetchFn(path, init);
  } catch {
    return { ok: false, error: "Could not reach the server" };
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok && body !== null) return { ok: true, value: body as T };
  const error =
    typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
      ? body.error
      : `The server answered with HTTP ${res.status}`;
  return { ok: false, error };
}

export function loadTasks(fetchFn: Fetch = fetch): Promise<Result<Task[]>> {
  return call("/api/tasks", undefined, fetchFn);
}

export function saveTask(text: string, fetchFn: Fetch = fetch): Promise<Result<Task>> {
  return call(
    "/api/tasks",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) },
    fetchFn,
  );
}

export function markComplete(id: number, fetchFn: Fetch = fetch): Promise<Result<Task>> {
  return call(`/api/tasks/${id}/complete`, { method: "POST" }, fetchFn);
}

/** Folds a task the server returned into the list: replaces it by id or adds it, in list order. */
export function mergeTask(tasks: Task[], task: Task): Task[] {
  return [...tasks.filter((t) => t.id !== task.id), task].sort((a, b) => a.position - b.position || a.id - b.id);
}
