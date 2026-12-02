import { TasksWidget } from "./TasksWidget";

// The page. Each widget loads its own data, so one failing widget doesn't hold the others.
export function App() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "2rem auto", padding: "0 1rem" }}>
      <h1>Cockpit</h1>
      <TasksWidget />
    </main>
  );
}
