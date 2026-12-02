import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Your own profile is not a place to block or report anyone: the only attendee
// it can name is you. Those actions live on another attendee's profile and on a
// conversation (web#15), so this page must never call them.
const source = readFileSync(
  new URL("../app/attendee/profile/profile-home.tsx", import.meta.url),
  "utf8",
);

test("your own profile cannot block or report you", () => {
  assert.ok(
    !source.includes('"/blocks"'),
    "no block request from your profile",
  );
  assert.ok(
    !source.includes('"/reports"'),
    "no report request from your profile",
  );
  assert.ok(!source.includes("Block this person"));
  assert.ok(!source.includes("Report this person"));
});

test("your own profile edits it, and its account screen deletes the account", () => {
  const menu = readFileSync(
    new URL("../components/attendee/profile-menu.tsx", import.meta.url),
    "utf8",
  );
  const account = readFileSync(
    new URL("../components/attendee/account-actions.tsx", import.meta.url),
    "utf8",
  );
  assert.match(account, /api\.DELETE\("\/me"(?:,|\))/, "delete account stays");
  assert.ok(!source.includes("api.DELETE"), "not on the profile page itself");
  assert.ok(
    menu.includes("/attendee/profile/account"),
    "account screen linked",
  );
  assert.ok(
    source.includes("<AttendeeProfileMenu />"),
    "profile mounts its settings menu",
  );
  assert.ok(menu.includes("/attendee/profile/edit"), "edit stays");
  assert.ok(menu.includes("/attendee/profile/settings"), "settings stay");
});
