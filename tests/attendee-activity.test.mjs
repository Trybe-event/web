import test from "node:test";
import assert from "node:assert/strict";

import { eventFacts, eventState, tiles } from "../lib/attendee-activity.ts";

const now = new Date("2026-12-02T12:00:00Z");
const event = (over) => ({
  status: "ended",
  starts_at: "2026-11-20T09:00:00Z",
  ends_at: "2026-11-20T17:00:00Z",
  checkin_enabled: true,
  membership_status: "active",
  checked_in: false,
  saved_sessions: 0,
  connections: 0,
  conversations: 0,
  messages_sent: 0,
  ...over,
});

test("each event shows where the attendee stands", () => {
  assert.equal(eventState(event({ checked_in: true }), now), "checked_in");
  assert.equal(
    eventState(event({ membership_status: "left", checked_in: true }), now),
    "left",
  );
  assert.equal(
    eventState(
      event({ status: "published", starts_at: "2026-12-10T09:00:00Z" }),
      now,
    ),
    "upcoming",
  );
  assert.equal(eventState(event({ checkin_enabled: false }), now), "joined");
});

test("event facts leave out what did not happen", () => {
  assert.deepEqual(
    [
      ...eventFacts(
        event({
          saved_sessions: 1,
          connections: 3,
          conversations: 1,
          messages_sent: 9,
        }),
      ),
    ],
    ["Saved 1 session", "Met 3 people", "1 conversation", "9 messages sent"],
  );
  assert.deepEqual(
    [...eventFacts(event({ connections: 1 }))],
    ["Met 1 person"],
  );
  assert.equal(eventFacts(event({})).length, 0);
});

const totals = (over = {}) => ({
  connections: 0,
  conversations: 0,
  messages_sent: 0,
  last_30_days: { connections: 0, conversations: 0 },
  ...over,
});
const plain = (value) => JSON.parse(JSON.stringify(value));

test("tiles say what changed this month, or nothing yet", () => {
  const joined = (days) =>
    new Date(now.getTime() - days * 86400000).toISOString();
  const t = tiles(
    [
      event({ checked_in: true, joined_at: joined(40) }),
      event({ joined_at: joined(3) }),
    ],
    totals({
      connections: 4,
      conversations: 2,
      last_30_days: { connections: 3, conversations: 0 },
    }),
    now,
  );
  assert.deepEqual(plain(t.events), { direction: "up", text: "+1 this month" });
  assert.deepEqual(plain(t.checkedIn), {
    value: 1,
    change: { direction: "down", text: "Missed 1" },
  });
  assert.deepEqual(plain(t.connections), {
    direction: "up",
    text: "+3 this month",
  });
  assert.deepEqual(plain(t.conversations), {
    direction: "flat",
    text: "None new this month",
  });

  const empty = tiles(
    [event({ status: "published", ends_at: null, joined_at: joined(1) })],
    totals(),
    now,
  );
  assert.deepEqual(plain(empty.connections), {
    direction: "flat",
    text: "None yet",
  });
  assert.deepEqual(plain(empty.checkedIn.change), {
    direction: "flat",
    text: "None yet",
  });

  const allIn = tiles(
    [event({ checked_in: true, joined_at: joined(50) })],
    totals(),
    now,
  );
  assert.deepEqual(plain(allIn.checkedIn.change), {
    direction: "up",
    text: "None missed",
  });
  assert.deepEqual(plain(allIn.events), {
    direction: "flat",
    text: "None new this month",
  });
});
