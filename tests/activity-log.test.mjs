// The activity log reads as short lines, and arrives through the shared live stream.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { describe, VIEWER_TAGS } from "../lib/activity-log.ts";

const entry = (action, detail = {}, extra = {}) => ({
  id: 1,
  tag: "auth",
  action,
  at: "2026-12-04T10:00:00Z",
  actor_type: "attendee",
  actor_id: null,
  actor_name: null,
  event_id: null,
  event_name: "DevFest",
  detail,
  ...extra,
});

test("entries read as one short line with a detail line", () => {
  assert.deepEqual(
    describe(
      entry("session.signed_in", {
        browser: "Safari",
        device: "iPhone",
        city: "Lagos",
        country: "NG",
        impersonated: false,
      }),
    ),
    { title: "Signed in", meta: "Safari on iPhone · Lagos, NG" },
  );
  assert.equal(
    describe(entry("page.visit", { path: "/events" })).title,
    "Opened /events",
  );
  assert.equal(describe(entry("membership.active")).title, "Joined DevFest");
  assert.deepEqual(
    describe(entry("system.report_recovered", { attempts: 1 })),
    {
      title: "Report for DevFest ready",
      meta: "Built after a retry",
    },
  );
  assert.equal(
    describe(entry("system.email_retrying", { kind: "welcome" })).title,
    "Welcome email failed",
  );
  assert.equal(describe(entry("something.new")).title, "something.new");
  assert.equal(
    describe(entry("event.published", {}, { event_name: null, event_id: "e1" }))
      .title,
    "Published a deleted event",
  );
  assert.deepEqual(describe(entry("admin.suspend", { reason: "Spam" })), {
    title: "Suspended an account",
    meta: "Spam",
  });
  assert.equal(
    describe(entry("registration.approve")).title,
    "Approved a registration for DevFest",
  );
});

test("a settings change says what changed", () => {
  const meta = (detail) =>
    describe(entry("admin.settings_changed", detail)).meta;
  assert.equal(meta({ signups_open: false }), "Paused sign-ups");
  assert.equal(
    meta({
      banner: "Back at 6pm",
      categories_added: ["Chess"],
      categories_removed: ["Music", "Other"],
      emails_off: ["welcome", "entry_pass"],
    }),
    "Banner: Back at 6pm · Added Chess · Removed Music, Other · Emails off: Welcome, Entry pass",
  );
  assert.equal(
    meta({ banner: "", signups_open: true, emails_on: ["welcome"] }),
    "Took the banner down · Opened sign-ups · Emails on: Welcome",
  );
});

test("organizers read what Trybe did to their event, and why", () => {
  assert.deepEqual(
    describe(entry("admin.take_down", { reason: "Scam link" })),
    {
      title: "Trybe took down DevFest",
      meta: "Scam link",
    },
  );
  assert.equal(
    describe(entry("admin.feature")).title,
    "Trybe featured DevFest",
  );
});

test("attendees cannot filter by system or admin entries", () => {
  assert.deepEqual(VIEWER_TAGS.attendee, ["auth", "activity", "navigation"]);
});

test("the live stream hears named notification and activity events", () => {
  const live = readFileSync(
    new URL("../lib/live-events.ts", import.meta.url),
    "utf8",
  );
  assert.match(live, /addEventListener\("notification"/);
  assert.match(live, /addEventListener\("activity"/);
  assert.ok(!live.includes("onmessage"), "onmessage never hears named events");
  const log = readFileSync(
    new URL("../components/activity/activity-log.tsx", import.meta.url),
    "utf8",
  );
  assert.match(log, /subscribeLive\(\{ activity: reload, resync: reload \}\)/);
  assert.ok(!/setInterval|setTimeout/.test(log), "the log never polls");
});
