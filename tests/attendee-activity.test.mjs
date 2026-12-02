import test from "node:test";
import assert from "node:assert/strict";

import { eventFacts, eventState, summary } from "../lib/attendee-activity.ts";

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

test("summary reads plainly in each case", () => {
  assert.match(
    summary([], { connections: 0, conversations: 0, messages_sent: 0 }),
    /^Join an event/,
  );
  assert.equal(
    summary([event({ checked_in: true }), event({})], {
      connections: 4,
      conversations: 2,
      messages_sent: 7,
    }),
    "You've joined 2 events and checked in at 1 event. You're connected with 4 people, and you've had 2 conversations.",
  );
  assert.match(
    summary([event({})], {
      connections: 0,
      conversations: 0,
      messages_sent: 0,
    }),
    /You've joined 1 event\. You haven't connected with anyone yet\./,
  );
  assert.match(
    summary([event({})], {
      connections: 1,
      conversations: 0,
      messages_sent: 0,
    }),
    /connected with 1 person, but you haven't started a conversation yet\.$/,
  );
});
