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

test("an administrator without two-step verification gets the setup screen", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path) =>
    readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const layout = read("app/admin/(workspace)/layout.tsx");
  assert.match(layout, /state === "two-step"[\s\S]*<TwoStepSetup \/>/);
  const gate = read("lib/admin.ts");
  assert.match(gate, /two_step_verified \? "allowed" : "two-step"/);
  assert.match(
    gate,
    /=== "allowed"/,
    "only a verified session counts as allowed",
  );
});
