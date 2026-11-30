// The notification stream is open only while the page can be seen (lib/visible-stream.ts).
import test from "node:test";
import assert from "node:assert/strict";

import { HIDDEN_GRACE_MS, streamWhileVisible } from "../lib/visible-stream.ts";

function fakePage(state = "visible") {
  const listeners = new Set();
  const timers = new Map();
  let next = 1;
  const opened = [];
  class FakeSource {
    constructor(url) {
      this.url = url;
      this.closed = false;
      opened.push(this);
    }
    close() {
      this.closed = true;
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
    runTimers() {
      for (const [id, t] of [...timers]) {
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
  assert.deepEqual(calls, [false]);

  page.show("hidden");
  assert.equal(page.opened[0].closed, false, "kept during the grace period");
  assert.equal([...page.timers.values()][0].ms, HIDDEN_GRACE_MS);
  page.runTimers();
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
  assert.equal(page.opened[0].closed, false);
});

test("a page opened in the background waits until it is shown", () => {
  const page = fakePage("hidden");
  const calls = [];
  streamWhileVisible("/s", (s, resumed) => calls.push(resumed), page.env);
  assert.equal(page.opened.length, 0);
  page.show("visible");
  assert.equal(page.opened.length, 1);
  assert.deepEqual(calls, [false]);
});
