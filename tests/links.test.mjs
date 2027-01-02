// Links in chat messages: what becomes a link, and what its card may do.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const loaded = { exports: {} };
vm.runInNewContext(
  `(function(module,exports){${
    ts.transpileModule(read("lib/messaging/thread.ts"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText
  }\n})`,
  { URL },
)(loaded, loaded.exports);
const links = (body) =>
  Array.from(loaded.exports.withLinks(body))
    .filter((p) => p.href)
    .map((p) => p.href);

// The same cases as the API's TestFirstURL, so the card belongs to the link shown.
test("finds the links people mean", () => {
  for (const [body, want] of [
    ["no link here", []],
    ["see https://trybe.events/a?b=1#c.", ["https://trybe.events/a?b=1#c"]],
    [
      "(https://en.wikipedia.org/wiki/Go_(game))",
      ["https://en.wikipedia.org/wiki/Go_(game)"],
    ],
    [
      "HTTPS://Example.com/x, then http://b.com",
      ["HTTPS://Example.com/x", "http://b.com"],
    ],
    ["www.example.com!", ["https://www.example.com"]],
    ["https://localhost", []],
    ["www... (www.)", []],
    ["http://xn--a.evil.com/", []],
    ["https://…", []],
  ])
    assert.deepEqual(links(body), want, body);
});

test("nothing but web links can be opened", () => {
  for (const body of [
    "javascript:alert(1)",
    "data:text/html,x",
    "ftp://example.com",
  ])
    assert.deepEqual(links(body), []);
});

test("a link its card already shows isn't repeated", () => {
  const url = "https://trybe.events/x";
  for (const [body, want] of [
    [url, ""],
    [`The plan is here: ${url}.`, "The plan is here:"],
    [`${url}\nsee you there`, "see you there"],
    // Mid-sentence it stays, or the sentence would stop making sense.
    [`if ${url} is down, call me`, `if ${url} is down, call me`],
    [`${url} and https://b.com`, "and https://b.com"],
    [`${url} ${url}`, ""],
    [`${url}, ${url}`, ""],
    [`see this\n${url}\n${url}`, "see this"],
    [`${url} look ${url}`, "look"],
    [`... https://b.com or ${url} first`, `... https://b.com or ${url} first`],
    ["no link", "no link"],
  ])
    assert.equal(
      Array.from(loaded.exports.withLinks(body, url))
        .map((p) => p.text)
        .join(""),
      want,
      body,
    );
});

test("the message keeps every character", () => {
  const body = "a https://x.com/y.\nb (www.z.com) c";
  assert.equal(
    loaded.exports
      .withLinks(body)
      .map((p) => p.text)
      .join(""),
    body,
  );
});

test("the newest message stays in view when its card appears", () => {
  assert.match(
    read("components/messaging/conversation-thread.tsx"),
    /resized\.observe\(list\.firstElementChild\)/,
  );
});

test("the card shows the link's own address and never contacts the site", () => {
  const card = read("components/messaging/link-card.tsx");
  assert.match(card, /new URL\(link\.url\)\.hostname/);
  assert.match(card, /src=\{`\/api\/conversations\//);
  assert.match(card, /rel="noopener noreferrer nofollow"/);
});

test("a card on its way shows moving dots, and never for ever", () => {
  const row = read("components/messaging/message-row.tsx");
  assert.match(row, /const loading = !link && message\.link_loading/);
  assert.match(row, /\{loading && <LinkLoading mine=\{mine\} \/>\}/);
  assert.match(
    read("components/messaging/link-card.tsx"),
    /aria-label="Loading the preview"/,
  );
  const css = read("app/globals.css");
  assert.match(css, /\.link-loading \{[^}]*link-loading-over 1ms 30s forwards/);
  assert.match(
    css,
    /prefers-reduced-motion: reduce\) \{\s*\.link-loading i \{\s*animation: none/,
  );
});

test("the answer to a slow send never undoes its card", () => {
  assert.match(
    read("components/messaging/conversation-thread.tsx"),
    /mergeMessages\(\[sent\], current\)/,
  );
});

test("one broken card never stops a chat from opening", () => {
  assert.match(
    read("components/messaging/message-row.tsx"),
    /message\.link && URL\.canParse\(message\.link\.url\)/,
  );
});

test("a card growing during a scroll isn't the reader leaving the end", () => {
  assert.match(
    read("components/messaging/conversation-thread.tsx"),
    /if \(list\.scrollHeight !== followedHeight\.current\) return;\s+stickToBottom/,
  );
});
