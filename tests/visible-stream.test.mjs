// The notification stream is the only way the page hears about new data: it is open
// while the page can be seen, and nothing polls (lib/visible-stream.ts).
import test from "node:test";
import assert from "node:assert/strict";

import {
  HIDDEN_GRACE_MS,
  RECONNECT_MS,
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
      this.handlers = { error: [] };
      opened.push(this);
    }
    addEventListener(type, fn) {
      this.handlers[type]?.push(fn);
    }
    close() {
      this.closed = true;
      this.readyState = 2;
    }
    fail(readyState) {
      this.readyState = readyState;
      for (const fn of this.handlers.error) fn();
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
    run(ms) {
      for (const [id, t] of [...timers]) {
        if (t.ms !== ms) continue;
        timers.delete(id);
        t.fn();
      }
    },
  };
}

test("a hidden tab closes its stream after the grace period and reopens on return", () => {
  const page = fakePage();
  const calls = [];
  const stop = streamWhileVisible(
    "/s",
    (s, resumed) => calls.push(resumed),
    page.env,
  );
  assert.equal(page.opened.length, 1);
  page.show("hidden");
  assert.equal(page.opened[0].closed, false, "kept during the grace period");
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
  streamWhileVisible("/s", () => {}, page.env);
  page.show("hidden");
  page.show("visible");
  assert.equal(page.timers.size, 0, "the pending close is cancelled");
  assert.equal(page.opened.length, 1);
});

test("a page opened in the background waits until it is shown", () => {
  const page = fakePage("hidden");
  streamWhileVisible("/s", () => {}, page.env);
  assert.equal(page.opened.length, 0);
  page.show("visible");
  assert.equal(page.opened.length, 1);
});

test("a refused stream is reopened later; nothing is fetched on a timer", () => {
  const page = fakePage();
  const calls = [];
  const stop = streamWhileVisible(
    "/s",
    (s, resumed) => calls.push(resumed),
    page.env,
  );
  page.opened[0].fail(0);
  assert.equal(
    page.timers.size,
    0,
    "EventSource retries a dropped connection itself",
  );
  page.opened[0].fail(2);
  assert.equal(page.opened[0].closed, true);
  assert.deepEqual(
    [...page.timers.values()].map((t) => t.ms),
    [RECONNECT_MS],
    "the only timer reopens the stream",
  );
  page.run(RECONNECT_MS);
  assert.equal(page.opened.length, 2);
  assert.deepEqual(calls, [false, true]);
  stop();
  assert.equal(page.timers.size, 0);
});
