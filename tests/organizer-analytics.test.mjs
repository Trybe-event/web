import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(
  new URL("../lib/organizer-analytics.ts", import.meta.url),
  "utf8",
);
const javascript = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const loaded = { exports: {} };
vm.runInNewContext(`(function(module,exports){${javascript}\n})`, {
  Date,
  Map,
  Math,
  Number,
})(loaded, loaded.exports);
const { totals, byCategory, summary, came, changes } = loaded.exports;

const event = (over) => ({
  id: "e",
  name: "Event",
  status: "ended",
  category: null,
  starts_at: "2026-11-01T09:00:00Z",
  checkin_enabled: false,
  registered: 0,
  admitted: 0,
  checked_in: 0,
  connections: 0,
  ...over,
});

const events = [
  event({
    id: "a",
    category: "Technology",
    checkin_enabled: true,
    registered: 120,
    admitted: 100,
    checked_in: 80,
    connections: 40,
  }),
  event({
    id: "b",
    category: "Music",
    admitted: 50,
    registered: 50,
    connections: 50,
  }),
  event({
    id: "c",
    status: "published",
    admitted: 10,
    registered: 12,
    connections: 0,
  }),
];

test("people who came are the checked in, or the admitted where check-in was off", () => {
  assert.equal(came(events[0]), 80);
  assert.equal(came(events[1]), 50);
  // Check-in on but nobody scanned yet: fall back to admitted.
  assert.equal(came(event({ checkin_enabled: true, admitted: 7 })), 7);
});

test("totals add up the rows and rate check-in only where it was on", () => {
  const t = totals(events);
  assert.equal(t.events, 3);
  assert.equal(t.ended, 2);
  assert.equal(t.admitted, 160);
  assert.equal(t.registered, 182);
  assert.equal(t.checkinEvents, 1);
  assert.equal(t.checkinRate, 0.8);
  assert.equal(t.people, 140);
  assert.equal(t.connections, 90);
  assert.equal(t.perPerson, 90 / 140);
  assert.equal(totals([]).perPerson, null);
});

test("categories rank by connections per person and put no category last", () => {
  const rows = byCategory(events);
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(rows.map((r) => [r.category, r.events, r.perPerson])),
    ),
    [
      ["Music", 1, 1],
      ["Technology", 1, 0.5],
      ["No category", 1, 0],
    ],
  );
});

test("summary says what happened in plain words", () => {
  assert.equal(
    summary(events, {
      unique: 140,
      one_event: 130,
      two_events: 8,
      three_plus_events: 2,
    }),
    "Across 3 events, 160 registrations were admitted. At the event with check-in on, 80% of admitted people checked in. People made 90 connections, 0.6 for each person who came. 10 people of 140 came to more than one of your events.",
  );
  assert.match(
    summary([event({ admitted: 3 })], {
      unique: 3,
      one_event: 3,
      two_events: 0,
      three_plus_events: 0,
    }),
    /None of your 3 attendees has come to a second event yet\.$/,
  );
  assert.match(
    summary([], {
      unique: 0,
      one_event: 0,
      two_events: 0,
      three_plus_events: 0,
    }),
    /^Publish an event/,
  );
});

const plain = (value) => JSON.parse(JSON.stringify(value));

test("the latest event is compared with the one before", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  const list = [
    event({
      id: "a",
      starts_at: "2026-10-01T09:00:00Z",
      checkin_enabled: true,
      admitted: 10,
      checked_in: 8,
      connections: 4,
    }),
    event({
      id: "b",
      starts_at: "2026-11-20T09:00:00Z",
      checkin_enabled: true,
      admitted: 12,
      checked_in: 6,
      connections: 12,
    }),
    event({
      id: "c",
      status: "published",
      starts_at: "2027-01-10T09:00:00Z",
      admitted: 40,
    }),
  ];
  const c = plain(changes(list, now));
  assert.deepEqual(c.events, { direction: "up", text: "+1 this month" });
  assert.deepEqual(c.admitted, { direction: "up", text: "+2 vs last event" });
  assert.deepEqual(c.showedUp, {
    direction: "down",
    text: "−30 pts vs last event",
  });
  assert.deepEqual(c.perPerson, {
    direction: "up",
    text: "+1.5 vs last event",
  });

  const one = plain(changes([list[0]], now));
  assert.deepEqual(one.admitted, {
    direction: "flat",
    text: "No earlier event",
  });
  assert.deepEqual(one.events, { direction: "flat", text: "None this month" });

  const same = plain(
    changes(
      [list[0], { ...list[0], id: "d", starts_at: "2026-11-01T09:00:00Z" }],
      now,
    ),
  );
  assert.deepEqual(same.admitted, {
    direction: "flat",
    text: "Same as last event",
  });
});
