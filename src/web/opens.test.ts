import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { recordOpen } from "./opens";
import type { Fetch } from "./tasks";

let errorSpy: ReturnType<typeof spyOn>;
beforeEach(() => {
  errorSpy = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => errorSpy.mockRestore());

test("recordOpen posts to /api/opens", async () => {
  const calls: [string, RequestInit | undefined][] = [];
  const fake: Fetch = async (input, init) => {
    calls.push([input, init]);
    return new Response(null, { status: 204 });
  };
  await recordOpen(fake);
  expect(calls).toEqual([["/api/opens", { method: "POST" }]]);
  expect(errorSpy).not.toHaveBeenCalled();
});

test("a failed open is logged, never thrown", async () => {
  await recordOpen(async () => new Response("boom", { status: 500 }));
  await recordOpen(async () => {
    throw new TypeError("fetch failed");
  });
  expect(errorSpy).toHaveBeenCalledTimes(2);
});
