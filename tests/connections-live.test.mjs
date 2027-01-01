// The connection lists and the bell reload on a push or on each other's actions, never on
// a timer (lib/use-connections-live.ts, lib/live-events.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function compile(file, dependencies) {
  const source = ts.transpileModule(
    readFileSync(new URL(file, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, {
    EventSource: { OPEN: 1 },
  })((name) => dependencies[name], loaded, loaded.exports);
  return loaded.exports;
}

test("lists reload when a connection changes and ignore everything else", () => {
  const handlers = {};
  const source = {
    readyState: 1,
    addEventListener: (type, fn) => (handlers[type] = fn),
  };
  let closed = false;
  const live = compile("../lib/live-events.ts", {
    "./visible-stream": {
      streamWhileVisible: (_, attach) => {
        attach(source, false);
        return () => (closed = true);
      },
    },
  });
  let stop;
  const { useConnectionsLive } = compile("../lib/use-connections-live.ts", {
    react: { useEffect: (effect) => (stop = effect()) },
    "./live-events": live,
  });
  let reloads = 0;
  useConnectionsLive(() => reloads++);

  const push = (data) => handlers.notification({ data });
  push(JSON.stringify({ kind: "connection_request" }));
  push(JSON.stringify({ kind: "connection_accepted" }));
  assert.equal(reloads, 2, "a pushed connection notification reloads");
  push(JSON.stringify({ kind: "message" }));
  push("not json");
  assert.equal(reloads, 2, "other events leave the lists alone");
  live.connectionsChanged();
  assert.equal(reloads, 3, "acting in the bell reloads the page behind it");
  stop();
  live.connectionsChanged();
  assert.equal(reloads, 3);
  assert.ok(closed, "the stream closes with its last listener");
});

test("the banner hears changes on a stream it never opens itself", () => {
  const handlers = {};
  let opened = 0;
  const live = compile("../lib/live-events.ts", {
    "./visible-stream": {
      streamWhileVisible: (_, attach) => {
        opened++;
        attach(
          {
            readyState: 1,
            addEventListener: (type, fn) => (handlers[type] = fn),
          },
          false,
        );
        return () => {};
      },
    },
  });
  let reloads = 0;
  const stop = live.listenLive({ platform: () => reloads++ });
  assert.equal(opened, 0, "a signed-out page opens no stream");
  live.subscribeLive({});
  assert.equal(opened, 1);
  handlers.platform();
  assert.equal(reloads, 1);
  handlers.activity();
  assert.equal(reloads, 1);
  stop();
  handlers.platform();
  assert.equal(reloads, 1);
});
