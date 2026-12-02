import type { Fetch } from "./tasks";

// Records this page load for the bet. It is a follow-up record, not the owner's data,
// so a failure is logged and never blocks or breaks the page.
export async function recordOpen(fetchFn: Fetch = fetch): Promise<void> {
  try {
    const res = await fetchFn("/api/opens", { method: "POST" });
    if (!res.ok) console.error("Could not record this page open", `HTTP ${res.status}`);
  } catch (err) {
    console.error("Could not record this page open", err);
  }
}
