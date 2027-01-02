// A burst of live events must cost few requests and never show an older answer last.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(path, dependencies = {}, globals = {}) {
  const js = ts.transpileModule(
    readFileSync(new URL(path, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${js}\n})`, globals)(
    (name) => {
      assert.ok(name in dependencies, `unexpected import ${name}`);
      return dependencies[name];
    },
    loaded,
    loaded.exports,
  );
  return loaded.exports;
}

// A clock that only moves when told to.
function fakeClock() {
  let time = 0;
  let timers = [];
  return {
    now: () => time,
    setTimeout: (run, ms) => {
      const timer = { run, at: time + ms };
      timers.push(timer);
      return timer;
    },
    clearTimeout: (timer) => {
      timers = timers.filter((t) => t !== timer);
    },
    async advance(ms) {
      const end = time + ms;
      for (;;) {
        await settle();
        const next = timers
          .filter((t) => t.at <= end)
          .sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        time = next.at;
        timers = timers.filter((t) => t !== next);
        next.run();
      }
      time = end;
      await settle();
    },
  };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
const { refresher, RETRIES } = load(
  "../lib/refresher.ts",
  {},
  {
    AbortSignal: {
      timeout: (ms) => ({ ms }),
    },
  },
);

test("the first event loads at once and a burst shares one more load", async () => {
  const clock = fakeClock();
  let loads = 0;
  const r = refresher(async () => Boolean(++loads), 2000, clock);
  r.refresh();
  assert.equal(loads, 1, "no delay for a single message");
  for (let i = 0; i < 20; i++) r.refresh();
  await clock.advance(1999);
  assert.equal(loads, 1);
  await clock.advance(1);
  assert.equal(loads, 2);
  await clock.advance(60_000);
  assert.equal(loads, 2, "nothing loads without an event");
});

test("every load can time out, so a hung request can't stop live updates", () => {
  let signal;
  refresher(
    (given) => {
      signal = given;
      return new Promise(() => {});
    },
    2000,
    fakeClock(),
  ).refresh();
  assert.ok(signal.ms > 0 && signal.ms <= 30_000);
  for (const path of [
    "../lib/messaging/chats.ts",
    "../components/messaging/conversation-thread.tsx",
    "../components/notifications/notification-bell.tsx",
  ])
    assert.match(
      readFileSync(new URL(path, import.meta.url), "utf8"),
      /api\s*\.GET\([^)]*\bsignal\b/,
      `${path} passes the signal on`,
    );
});

test("loads never overlap, and an event during one is not lost", async () => {
  const clock = fakeClock();
  const answers = [];
  const r = refresher(
    () => new Promise((resolve) => answers.push(resolve)),
    2000,
    clock,
  );
  r.refresh();
  r.refresh(true);
  await clock.advance(5000);
  assert.equal(answers.length, 1, "waits for the slow answer");
  answers[0](true);
  await settle();
  assert.equal(answers.length, 2);
});

test("a failed load is retried a few times, further apart, then stops", async () => {
  const clock = fakeClock();
  let loads = 0;
  const r = refresher(
    async () => {
      loads++;
      throw new Error("offline");
    },
    1000,
    clock,
  );
  r.refresh();
  await clock.advance(1999);
  assert.equal(loads, 1);
  await clock.advance(600_000);
  assert.equal(loads, 1 + RETRIES);
  r.refresh();
  await settle();
  assert.equal(loads, 2 + RETRIES, "the next event starts again");
  r.stop();
  await clock.advance(600_000);
  assert.equal(loads, 2 + RETRIES);
});

test("a minute of constant chatting stays under the API's 120 requests", async () => {
  const gap = (path) =>
    Number(
      readFileSync(new URL(path, import.meta.url), "utf8")
        .match(/const GAP_MS = ([\d_]+)/)[1]
        .replaceAll("_", ""),
    );
  const clock = fakeClock();
  let requests = 0;
  const counted = async () => Boolean(++requests);
  const parts = [
    // The open chat loads its messages and marks them read.
    refresher(
      async () => {
        requests += 2;
        return true;
      },
      gap("../components/messaging/conversation-thread.tsx"),
      clock,
    ),
    refresher(counted, gap("../lib/messaging/chats.ts"), clock),
    refresher(
      counted,
      gap("../components/notifications/notification-bell.tsx"),
      clock,
    ),
  ];
  const bell = readFileSync(
    new URL(
      "../components/notifications/notification-bell.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(
    !bell.includes("refresh(true)"),
    "one notification per message must not skip the gap",
  );
  for (let i = 0; i < 240; i++) {
    for (const part of parts) part.refresh();
    await clock.advance(250);
  }
  assert.ok(requests <= 105, `${requests} requests leave room for sending`);
});

test("the shared chat list is read once for everyone, and a failure keeps it", async () => {
  let reply = {
    response: { ok: true },
    data: { items: [{ id: "one" }] },
  };
  let calls = 0;
  let listener;
  const subscribers = [];
  const chats = load("../lib/messaging/chats.ts", {
    react: {
      useSyncExternalStore: (subscribe, snapshot) => {
        subscribers.push(subscribe);
        return snapshot();
      },
    },
    "../api/client": {
      api: {
        GET: async () => {
          calls++;
          if (reply instanceof Error) throw reply;
          return reply;
        },
      },
      errorMessage: (_error, fallback) => fallback,
    },
    "../live-events": {
      subscribeLive: (l) => {
        listener = l;
        return () => (listener = undefined);
      },
    },
    "../refresher": { refresher: (run) => refresher(run, 0, fakeClock()) },
    "./inbox": { orderedConversations: (items) => items },
  });
  const read = () => chats.useChats();
  assert.equal(read().items, undefined, "unknown is not an empty list");
  const leave = [subscribers[0](() => {}), subscribers[0](() => {})];
  await settle();
  assert.equal(calls, 1, "two parts of the page, one request");
  assert.equal(read().items[0].id, "one");

  for (const problem of [
    new Error("offline"),
    { response: { ok: false, status: 503 } },
    { response: { ok: true } },
  ]) {
    reply = problem;
    listener.chat();
    await settle();
    assert.equal(read().items[0].id, "one", "a failure is not an empty inbox");
    assert.ok(read().failure);
  }

  const before = calls;
  listener.message('{"kind":"organizer_update"}');
  await settle();
  assert.equal(calls, before);
  listener.message('{"kind":"connection_accepted"}');
  await settle();
  assert.equal(calls, before + 1, "an accepted request starts a chat");

  for (const stop of leave) stop();
  assert.equal(listener, undefined);
  assert.equal(read().items, undefined, "the next person starts with nothing");
});

test("a draft belongs to one chat and survives leaving it", () => {
  const { setDraft, useDraft } = load("../lib/messaging/drafts.ts", {
    react: { useSyncExternalStore: (_subscribe, read) => read() },
  });
  setDraft("chat:bola", () => "see you at 5");
  assert.equal(useDraft("chat:bola"), "see you at 5");
  assert.equal(useDraft("chat:ada"), "", "the other side has their own");
  setDraft("chat:bola", (now) => `failed\n${now}`);
  assert.equal(useDraft("chat:bola"), "failed\nsee you at 5");
  setDraft("chat:bola", () => "");
  assert.equal(useDraft("chat:bola"), "");
});
