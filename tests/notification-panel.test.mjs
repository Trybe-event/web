// The bell opens a dropdown panel in place instead of navigating to a page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the bell is a button that opens a popover panel, not a link", () => {
  const bell = read("components/notifications/notification-bell.tsx");
  assert.match(bell, /<button[\s\S]*popoverTarget=\{panelId\}/);
  assert.match(bell, /popover="auto"/, "outside clicks and Escape close it");
  assert.ok(!bell.includes("next/link"), "the bell no longer navigates");
  assert.match(bell, /<NotificationCenter[\s\S]*onNavigate=\{close\}/);
  assert.match(
    bell,
    /useEffect\(close, \[pathname, close\]\)/,
    "closes on navigation",
  );
});

test("the panel list scrolls on its own and closes before navigating", () => {
  const center = read("components/notifications/notification-center.tsx");
  assert.match(center, /overflow-y-auto overscroll-contain/);
  assert.match(center, /onNavigate\?\.\(\);\s*router\.push\(href\)/);
});

test("the panel shows four or five and scrolls, with read items faint", () => {
  const center = read("components/notifications/notification-center.tsx");
  assert.match(
    center,
    /max-h-\[min\(72vh,440px\)\]/,
    "the panel stops at about five items",
  );
  assert.match(center, /n\.read \? "font-normal text-muted" : "font-semibold"/);
  assert.match(center, /Mark all read/);
  assert.match(
    center,
    /All read/,
    "the panel says when nothing is left unread",
  );
});

test("chart hover areas cannot widen the page and change notes wrap", () => {
  const charts = read("components/organizer/analytics-charts.tsx");
  assert.match(charts, /relative overflow-x-clip/);
  assert.ok(!charts.includes('className="truncate">{change.text}'));
});

test("live updates come from one shared push stream, never a timer", () => {
  for (const path of [
    "components/notifications/notification-bell.tsx",
    "components/notifications/use-notification-stream.ts",
    "components/messaging/conversation-thread.tsx",
    "components/messaging/message-alert.tsx",
    "lib/messaging/chats.ts",
    "components/organizer/event-report.tsx",
    "lib/visible-stream.ts",
  ]) {
    const source = read(path);
    assert.ok(
      !/setInterval\(\s*\(\)\s*=>\s*void\s*(refresh|load)/.test(source),
      `${path} polls`,
    );
  }
  for (const path of [
    "components/notifications/notification-bell.tsx",
    "components/notifications/use-notification-stream.ts",
    "components/messaging/conversation-thread.tsx",
    "components/messaging/message-alert.tsx",
    "lib/messaging/chats.ts",
  ])
    assert.match(
      read(path),
      /subscribeLive\(/,
      `${path} uses the shared stream`,
    );
});
