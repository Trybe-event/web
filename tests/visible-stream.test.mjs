// The notification stream is open only while the page can be seen, and falls back to
// polling when it cannot connect (lib/visible-stream.ts).
import test from "node:test";
import assert from "node:assert/strict";

import {
  HIDDEN_GRACE_MS,
  POLL_MS,
  STREAM_FAILURES,
  STREAM_RETRY_MS,
  streamWhileVisible,
} from "../lib/visible-stream.ts";

function fakePage(state = "visible") {
  const listeners = new Set();
  const timers = new Map();
  let next = 1;
  const opened = [];
  class FakeSource {
    constructor(url) {
      this.url = url;
      this.closed = false;
      this.readyState = 0;
      this.handlers = { open: [], error: [] };
      opened.push(this);
    }
    addEventListener(type, fn) {
      this.handlers[type].push(fn);
    }
    close() {
      this.closed = true;
      this.readyState = 2;
    }
    fire(type, readyState) {
      if (readyState !== undefined) this.readyState = readyState;
      for (const fn of this.handlers[type]) fn();
    }
  }
  const env = {
    document: {
      visibilityState: state,
      addEventListener: (_, fn) => listeners.add(fn),
      removeEventListener: (_, fn) => listeners.delete(fn),
    },
    EventSource: FakeSource,
    setTimeout: (fn, ms) => {
      const id = next++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
  };
  return {
    env,
    opened,
    timers,
    listeners,
    show(value) {
      env.document.visibilityState = value;
      for (const fn of listeners) fn();
    },
    // Runs every pending timer of the given length once.
    run(ms) {
      for (const [id, t] of [...timers]) {
        if (t.ms !== ms) continue;
        timers.delete(id);
        t.fn();
      }
    },
    pending(ms) {
      return [...timers.values()].filter((t) => t.ms === ms).length;
    },
  };
}

test("a hidden tab closes its stream after the grace period and reopens on return", () => {
  const page = fakePage();
  const calls = [];
  const stop = streamWhileVisible(
    "/s",
    (s, resumed) => calls.push(resumed),
    () => {},
    page.env,
  );
  assert.equal(page.opened.length, 1);
  assert.deepEqual(calls, [false]);

  page.show("hidden");
  assert.equal(page.opened[0].closed, false, "kept during the grace period");
  assert.equal(page.pending(HIDDEN_GRACE_MS), 1);
  page.run(HIDDEN_GRACE_MS);
  assert.equal(page.opened[0].closed, true);

  page.show("visible");
  assert.equal(page.opened.length, 2);
  assert.deepEqual(calls, [false, true], "the new stream is marked as resumed");

  stop();
  assert.equal(page.opened[1].closed, true);
  assert.equal(page.listeners.size, 0);
});

test("a quick tab switch keeps the same stream", () => {
  const page = fakePage();
  streamWhileVisible(
    "/s",
    () => {},
    () => {},
    page.env,
  );
  page.show("hidden");
  page.show("visible");
  assert.equal(page.timers.size, 0, "the pending close is cancelled");
  assert.equal(page.opened.length, 1);
  assert.equal(page.opened[0].closed, false);
});

test("a page opened in the background waits until it is shown", () => {
  const page = fakePage("hidden");
  const calls = [];
  streamWhileVisible(
    "/s",
    (s, resumed) => calls.push(resumed),
    () => {},
    page.env,
  );
  assert.equal(page.opened.length, 0);
  page.show("visible");
  assert.equal(page.opened.length, 1);
  assert.deepEqual(calls, [false]);
});

test("a stream that keeps failing switches to polling, then tries again later", () => {
  const page = fakePage();
  let polls = 0;
  const calls = [];
  const stop = streamWhileVisible(
    "/s",
    (s, resumed) => calls.push(resumed),
    () => polls++,
    page.env,
  );
  const first = page.opened[0];
  for (let i = 1; i < STREAM_FAILURES; i++) first.fire("error", 0);
  assert.equal(polls, 0, "a few dropped connections are left to EventSource");
  first.fire("error", 0);
  assert.equal(first.closed, true);
  assert.equal(polls, 1, "polls at once on switching");

  page.run(POLL_MS);
  page.run(POLL_MS);
  assert.equal(polls, 3, "then on a timer");

  // Hidden: no polling. Shown again: one catch-up poll at once.
  page.show("hidden");
  assert.equal(page.pending(POLL_MS), 0);
  page.show("visible");
  assert.equal(polls, 4);

  page.run(STREAM_RETRY_MS);
  assert.equal(page.opened.length, 2, "the stream is tried again");
  assert.deepEqual(calls, [false, true]);
  assert.equal(page.pending(POLL_MS), 0, "and polling stops");

  stop();
  assert.equal(page.timers.size, 0);
});

test("a successful open resets the failure count", () => {
  const page = fakePage();
  let polls = 0;
  streamWhileVisible(
    "/s",
    () => {},
    () => polls++,
    page.env,
  );
  const s = page.opened[0];
  for (let round = 0; round < 3; round++) {
    for (let i = 1; i < STREAM_FAILURES; i++) s.fire("error", 0);
    s.fire("open", 1);
  }
  assert.equal(polls, 0);
  assert.equal(s.closed, false);
});

test("a stream the browser gives up on falls back at once", () => {
  const page = fakePage();
  let polls = 0;
  streamWhileVisible(
    "/s",
    () => {},
    () => polls++,
    page.env,
  );
  page.opened[0].fire("error", 2);
  assert.equal(polls, 1);
  assert.equal(page.opened[0].closed, true);
});
