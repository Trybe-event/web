import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(
  new URL("../lib/event-analytics.ts", import.meta.url),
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
  String,
  Array,
})(loaded, loaded.exports);
const {
  percent,
  hoursFor,
  busiestHour,
  hourLabel,
  analyticsCsv,
  journey,
  clockLabel,
  timeline,
  runningTotal,
  summary,
  eventChanges,
} = loaded.exports;

const analytics = {
  registrations: {
    by_status: {
      active: 2,
      pending: 0,
      waitlisted: 0,
      rejected: 0,
      left: 1,
      removed: 0,
    },
    total: 3,
  },
  checkin: {
    enabled: true,
    admitted: 2,
    checked_in: 1,
    not_checked_in: 1,
    rate: 0.5,
    days: [{ day: "2082-12-01", checked_in: 1 }],
    arrivals: [{ day: "2082-12-01", hour: 9, checked_in: 1 }],
  },
  sessions: [{ title: "=Keynote", starts_at: "", bookmarks: 2 }],
  networking: {
    requests_sent: 3,
    requests_accepted: 1,
    connections: 1,
    conversations: 1,
  },
  engagement: {
    questions_asked: 2,
    questions_answered: 1,
    announcements: 1,
    announcement_reach: 2,
  },
  questions: [
    {
      label: "Track",
      kind: "select",
      answered: 3,
      choices: [{ choice: "AI", people: 2 }],
    },
  ],
};

test("percentages and hour labels", () => {
  assert.equal(percent(0.5), "50%");
  assert.equal(percent(2 / 3), "67%");
  assert.equal(percent(null), "–");
  assert.equal(hourLabel(9), "09:00");
});

test("the hour chart always has 24 hours and finds the busiest", () => {
  const hours = hoursFor(
    [
      { day: "d1", hour: 9, checked_in: 4 },
      { day: "d1", hour: 10, checked_in: 7 },
      { day: "d2", hour: 9, checked_in: 50 },
    ],
    "d1",
  );
  assert.equal(hours.length, 24);
  assert.equal(hours[9].checked_in, 4);
  assert.equal(hours[0].checked_in, 0);
  assert.equal(busiestHour(hours).hour, 10);
  assert.equal(busiestHour(hoursFor([], "d1")), null);
});

test("the CSV has every section, quotes cells and stops formulas", () => {
  const lines = analyticsCsv(analytics, "Hack Day").trim().split("\r\n");
  assert.equal(lines[0], '"Section","Measure","Value"');
  for (const want of [
    '"Registrations","Admitted","2"',
    '"Check-in","Check-in rate","50%"',
    '"Arrivals by hour","2082-12-01 09:00","1"',
    `"Saved to My agenda","'=Keynote","2"`,
    '"Networking","Requests accepted","1"',
    '"Question: Track","AI","2"',
  ])
    assert.ok(lines.includes(want), want);
});

test("the journey shares everyone who registered and names the biggest loss", () => {
  const { rows, loss } = journey(
    { registered: 200, admitted: 180, checked_in: 90, connected: 60 },
    true,
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(rows.map((r) => [r.label, r.value, r.share]))),
    [
      ["Registered", 200, 100],
      ["Admitted", 180, 90],
      ["Checked in", 90, 45],
      ["Made a connection", 60, 30],
    ],
  );
  assert.deepEqual({ ...loss }, { label: "Checked in", lost: 90 });
  // Without check-in the step is left out; with nobody, nothing is lost.
  const off = journey(
    { registered: 0, admitted: 0, checked_in: 0, connected: 0 },
    false,
  );
  assert.equal(off.rows.length, 3);
  assert.equal(off.rows[0].share, 0);
  assert.equal(off.loss, null);
});

test("the running total counts earlier registrations and ends at the total", () => {
  const week = runningTotal(
    [
      { day: "2026-11-25", registrations: 3 },
      { day: "2026-11-28", registrations: 2 },
    ],
    15,
    "7d",
    "2026-11-29",
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(week.map((d) => d.total))),
    [10, 10, 13, 13, 13, 15, 15],
  );
});

test("the summary is one plain sentence for any event", () => {
  const base = {
    range: "all",
    activity: { registrations: 0 },
    registrations: { total: 1, by_status: { active: 1 } },
    checkin: { enabled: false, checked_in: 0, rate: null, arrivals: [] },
  };
  // A party with no capacity and no check-in.
  assert.equal(
    summary(base, "Rooftop Party", null),
    "Rooftop Party has 1 registration. 1 is admitted.",
  );
  // A conference with places, check-in and a busy hour, viewed for 7 days.
  assert.equal(
    summary(
      {
        range: "7d",
        activity: { registrations: 40 },
        registrations: { total: 120, by_status: { active: 100 } },
        checkin: {
          enabled: true,
          checked_in: 80,
          rate: 0.8,
          arrivals: [
            { day: "2026-11-28", hour: 9, checked_in: 50 },
            { day: "2026-11-28", hour: 10, checked_in: 30 },
          ],
        },
      },
      "DevFest",
      200,
    ),
    "DevFest has 120 registrations, 40 of them in the last 7 days. 100 are admitted, 50% of the 200 places. 80 checked in (80% of admitted), busiest at 9 AM on 28 Nov.",
  );
});

test("hours read like a clock and the timeline has no gaps", () => {
  assert.equal(clockLabel(0), "12 AM");
  assert.equal(clockLabel(9), "9 AM");
  assert.equal(clockLabel(12), "12 PM");
  assert.equal(clockLabel(17), "5 PM");
  const week = timeline(
    [{ day: "2026-11-27", registrations: 4 }],
    "7d",
    "2026-11-29",
  );
  assert.deepEqual(JSON.parse(JSON.stringify(week.map((d) => d.day))), [
    "2026-11-23",
    "2026-11-24",
    "2026-11-25",
    "2026-11-26",
    "2026-11-27",
    "2026-11-28",
    "2026-11-29",
  ]);
  assert.equal(week[4].registrations, 4);
  assert.equal(timeline([], "30d", "2026-11-29").length, 30);
  const all = timeline(
    [
      { day: "2026-10-01", registrations: 1 },
      { day: "2026-11-29", registrations: 2 },
    ],
    "all",
    "2026-11-29",
  );
  assert.equal(all.length, 60);
  assert.equal(all.at(-1).registrations, 2);
});

test("event tiles say what changed in plain notes", () => {
  const base = {
    range: "all",
    activity: { registrations: 0, connections: 0 },
    previous: null,
    byDay: [
      { day: "2026-11-20", registrations: 4 },
      { day: "2026-11-28", registrations: 2 },
      { day: "2026-12-02", registrations: 1 },
    ],
    today: "2026-12-02",
    registered: 7,
    admitted: 5,
    capacity: 5,
    checkedIn: 3,
    notCheckedIn: 2,
    questionsAsked: 3,
    questionsAnswered: 1,
    connections: 3,
    people: 3,
  };
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const all = plain(eventChanges(base));
  assert.deepEqual(all.registered, { direction: "up", text: "+3 this week" });
  assert.deepEqual(all.admitted, { direction: "up", text: "Full" });
  assert.deepEqual(all.showedUp, { direction: "flat", text: "2 not yet" });
  assert.deepEqual(all.questions, { direction: "down", text: "2 waiting" });
  assert.deepEqual(all.connections, {
    direction: "flat",
    text: "1.0 per person",
  });

  const week = plain(
    eventChanges({
      ...base,
      range: "7d",
      activity: { registrations: 2, connections: 0 },
      previous: { registrations: 5, connections: 0 },
      capacity: 10,
    }),
  );
  assert.deepEqual(week.registered, {
    direction: "down",
    text: "+2 in 7 days",
  });
  assert.deepEqual(week.connections, {
    direction: "flat",
    text: "None in 7 days",
  });
  assert.deepEqual(week.admitted, { direction: "flat", text: "5 places left" });
});
