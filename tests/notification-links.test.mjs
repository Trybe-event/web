import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(`(function(module,exports){${javascript}\n})`, {
    String,
    encodeURIComponent,
  })(loaded, loaded.exports);
  return loaded.exports;
}

const { notificationHref, bellLabel, aboutEmail, GMAIL_SEARCH_URL } = load(
  "../lib/notifications/links.ts",
);
const { attendeeSection } = load("../lib/attendee-navigation.ts");
const slugs = new Map([["e1", "devfest"]]);

test("each notification opens where it belongs", () => {
  const at = (kind, extra = {}) =>
    notificationHref(
      { kind, event_id: null, subject_id: null, ...extra },
      slugs,
      "attendee",
    );
  assert.equal(
    at("organizer_update", { event_id: "e1" }),
    "/events/devfest/updates",
  );
  assert.equal(
    at("question_answered", { event_id: "e1" }),
    "/events/devfest/updates",
  );
  // An event the attendee is no longer in has no code to link to.
  assert.equal(at("organizer_update", { event_id: "gone" }), "/attendee");
  assert.equal(at("message", { subject_id: "c1" }), "/attendee/inbox/c1");
  assert.equal(at("connection_accepted"), "/attendee/connections");
  assert.equal(at("connection_request"), "/attendee/requests");
  assert.equal(at("registered", { event_id: "e1" }), "/events/devfest");
});

test("organizer and admin notifications open their workspace pages", () => {
  const at = (kind, extra = {}) =>
    notificationHref(
      { kind, event_id: null, subject_id: null, ...extra },
      new Map(),
      "organizer",
    );
  assert.equal(
    at("registration_milestone", { event_id: "e1" }),
    "/organizer/events/e1/attendance",
  );
  assert.equal(
    at("checkin_milestone", { event_id: "e1" }),
    "/organizer/events/e1/attendance",
  );
  assert.equal(
    at("question_asked", { event_id: "e1" }),
    "/organizer/events/e1/engagement",
  );
  assert.equal(at("question_asked"), "/organizer");
  assert.equal(
    at("event_taken_down", { event_id: "e1" }),
    "/organizer/events/e1",
  );
  assert.equal(
    at("report_received", { subject_id: "r1" }),
    "/admin/reports/r1",
  );
  assert.equal(at("report_received"), "/admin/reports");
  assert.equal(
    at("verification_submitted", { subject_id: "o1" }),
    "/admin/users/o1",
  );
  assert.equal(
    at("verification_decided"),
    "/organizer/settings?section=verification",
  );
});

test("only email notifications open the spam help, which searches Gmail", () => {
  assert.equal(aboutEmail("welcome"), true);
  assert.equal(aboutEmail("registered"), true);
  assert.equal(aboutEmail("registration_milestone"), false);
  assert.equal(aboutEmail("message"), false);
  assert.equal(
    GMAIL_SEARCH_URL,
    "https://mail.google.com/mail/u/0/#search/Trybevent%40gmail.com",
  );
});

test("the bell shows nothing, a count, or 9+", () => {
  assert.equal(bellLabel(0), null);
  assert.equal(bellLabel(1), "1");
  assert.equal(bellLabel(9), "9");
  assert.equal(bellLabel(12), "9+");
});

test("the notifications page is not under the Profile tab", () => {
  assert.equal(
    attendeeSection("/attendee/notifications/preferences"),
    "notifications",
  );
  assert.equal(attendeeSection("/attendee/profile"), "profile");
});

test("an update from Trybe opens in the reader's own workspace", () => {
  for (const workspace of ["attendee", "organizer", "admin"])
    assert.equal(
      notificationHref(
        { kind: "platform_update", event_id: null, subject_id: "u1" },
        new Map(),
        workspace,
      ),
      `/${workspace}/updates#u1`,
    );
});
