import test from "node:test";
import assert from "node:assert/strict";

import { monthChange } from "../lib/admin-overview.ts";

test("each figure says what happened this month against the month before", () => {
  const c = (total, last, previous) => ({
    total,
    last_30_days: last,
    previous_30_days: previous,
  });
  assert.deepEqual(monthChange(c(0, 0, 0)), {
    direction: "flat",
    text: "None yet",
  });
  assert.deepEqual(monthChange(c(9, 0, 4)), {
    direction: "flat",
    text: "None this month",
  });
  assert.deepEqual(monthChange(c(9, 5, 2)), {
    direction: "up",
    text: "+5 this month",
  });
  assert.deepEqual(monthChange(c(9, 2, 5)), {
    direction: "down",
    text: "+2 this month",
  });
  assert.deepEqual(monthChange(c(9, 3, 3)), {
    direction: "flat",
    text: "+3 this month",
  });
});

test("an administrator without a verified session gets the two-step check", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path) =>
    readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const layout = read("app/admin/(workspace)/layout.tsx");
  assert.match(
    layout,
    /state === "challenge" \|\| state === "setup"[\s\S]*<TwoStepCheck mode=\{state\} \/>/,
  );
  const gate = read("lib/admin.ts");
  assert.match(gate, /step === "verified"\) return "allowed"/);
  // The check is Trybe's own API, not Clerk's second factor.
  const check = read("components/admin/two-step-check.tsx");
  assert.match(check, /"\/admin\/two-step\/setup"/);
  assert.match(
    check,
    /"\/admin\/two-step\/confirm" : "\/admin\/two-step\/verify"/,
  );
  assert.ok(!check.includes("@clerk/"));
});
