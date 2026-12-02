import { useEffect, useState, type FormEvent } from "react";
import type { Task } from "../server/db";
import { loadTasks, markComplete, mergeTask, saveTask } from "./tasks";

// Add a task, tick it off. Every change on screen comes from what the server returned.
export function TasksWidget() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTasks().then((result) => {
      if (result.ok) setTasks(result.value);
      else setError(result.error);
      setLoading(false);
    });
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    const result = await saveTask(text);
    if (!result.ok) return setError(result.error); // keep the typed text
    setTasks((current) => mergeTask(current, result.value));
    setText("");
    setError(null);
  }

  async function complete(id: number) {
    const result = await markComplete(id);
    if (!result.ok) return setError(result.error);
    setTasks((current) => mergeTask(current, result.value));
    setError(null);
  }

  return (
    <section aria-labelledby="tasks-heading">
      <h2 id="tasks-heading">Tasks</h2>
      <form onSubmit={add} style={{ display: "flex", gap: "0.5rem" }}>
        <input
          aria-label="New task"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a task"
          style={{ flex: 1, minWidth: 0 }}
        />
        <button type="submit">Add</button>
      </form>
      {error && (
        <p role="alert" style={{ color: "#b00020" }}>
          {error}
        </p>
      )}
      {loading ? (
        <p>Loading…</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0 }}>
          {tasks.map((task) => (
            <li key={task.id}>
              <label style={{ display: "flex", gap: "0.5rem", alignItems: "baseline" }}>
                <input
                  type="checkbox"
                  checked={task.done}
                  disabled={task.done}
                  onChange={() => complete(task.id)}
                  aria-label={`Complete ${task.text}`}
                />
                <span style={{ textDecoration: task.done ? "line-through" : undefined, overflowWrap: "anywhere" }}>
                  {task.text}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
