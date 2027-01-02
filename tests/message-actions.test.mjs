// Sliding a message to answer it, and reacting with an emoji.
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
)(loaded, loaded.exports);
const {
  MORE_EMOJIS,
  QUICK_EMOJIS,
  ownReaction,
  reactionSummary,
  swipeStep,
  withReaction,
} = loaded.exports;
const plain = (value) => structuredClone(value);
const bola = { attendee_id: "bola", full_name: "Bola" };

test("sliding right far enough answers, and left never does", () => {
  assert.equal(swipeStep(30, 2, false).reply, false);
  const far = swipeStep(200, 2, true);
  assert.equal(far.reply, true);
  assert.ok(far.offset > 0 && far.offset < 100, "it never leaves the chat");
  assert.deepEqual(plain(swipeStep(-200, 2, false)), {
    // Still a slide, so letting go of a link doesn't open it.
    swiping: true,
    cancelled: false,
    offset: 0,
    reply: false,
  });
  assert.equal(
    swipeStep(20, 0, true).reply,
    false,
    "sliding back before letting go changes your mind",
  );
});

test("scrolling and small movements never answer", () => {
  assert.deepEqual(plain(swipeStep(4, 3, false)), {
    swiping: false,
    cancelled: false,
    offset: 0,
    reply: false,
  });
  assert.equal(swipeStep(60, 80, false).cancelled, true);
  assert.equal(swipeStep(60, 80, false).reply, false);
});

test("reactions say who chose what, and equal ones are counted", () => {
  assert.equal(reactionSummary([], bola), null);
  const both = [
    { attendee_id: "bola", emoji: "👍" },
    { attendee_id: "me", emoji: "👍" },
  ];
  assert.deepEqual(plain(reactionSummary(both, bola)), {
    shown: "👍 2",
    label: "Reactions: 👍 from Bola, 👍 from you",
  });
  both[1].emoji = "🎉";
  assert.equal(reactionSummary(both, bola).shown, "👍🎉");
});

test("a new reaction replaces only your own, and can be taken away", () => {
  const message = {
    id: "m",
    reactions: [
      { attendee_id: "me", emoji: "👍" },
      { attendee_id: "bola", emoji: "😂" },
    ],
  };
  const emojis = (m) => plain(m.reactions.map((r) => r.emoji));
  assert.deepEqual(emojis(withReaction(message, "me", "bola", "🔥")), [
    "😂",
    "🔥",
  ]);
  assert.deepEqual(emojis(withReaction(message, "me", "bola", undefined)), [
    "😂",
  ]);
  assert.equal(message.reactions.length, 2, "the held message is untouched");
  assert.equal(ownReaction(message, "bola"), "👍");
  assert.match(
    read("components/messaging/conversation-thread.tsx"),
    /ownReaction\(m, otherId\) === emoji\s*\? withReaction\(m, "viewer", otherId, before\)/,
    "a late failure never undoes a newer choice",
  );
});

test("the picker offers exactly what the API accepts", () => {
  const contract = read("contract/openapi.yaml").match(
    /ReactionEmoji:\s+type: string\s+enum: \[(.*)\]/,
  )[1];
  assert.deepEqual(
    plain([...QUICK_EMOJIS, ...MORE_EMOJIS]).sort(),
    contract
      .split(", ")
      .map((e) => e.replaceAll('"', ""))
      .sort(),
  );
  assert.equal(QUICK_EMOJIS.length, 6);
});

test("a mouse can slide a message too, also one that is a link", () => {
  const row = read("components/messaging/message-row.tsx");
  assert.doesNotMatch(row, /pointerType === "mouse" \|\|/);
  // Once the chat has ended it answers nothing, but it still isn't a tap on the link.
  assert.match(
    row,
    /if \(step\.swiping && !onReply\) \{\s+start\.swiping = true;/,
  );
  assert.match(row, /onDragStart=\{\(event\) => event\.preventDefault\(\)\}/);
});

test("each way to answer or react also works without touch", () => {
  const row = read("components/messaging/message-row.tsx");
  assert.match(row, /"React, reply and more"/);
  assert.match(row, /onPointerCancel=\{release\}/, "scrolling cancels a slide");
  const thread = read("components/messaging/conversation-thread.tsx");
  assert.match(thread, /reply_to_id: quoted\?\.id/);
  assert.match(
    thread,
    /setReplyTo\(\(now\) => now \?\? quoted\)/,
    "a failed send keeps what it answers",
  );
});

test("a message can still be reported after the chat ended", () => {
  const menu = read("components/messaging/message-menu.tsx");
  const report = menu.slice(menu.indexOf("isOwnMessage(message, otherId)"));
  assert.match(report, /onReport\(\)/);
  assert.ok(!report.includes("ended"), "Report doesn't depend on the chat");
  assert.doesNotMatch(
    read("components/messaging/conversation-thread.tsx"),
    /chosen && !state\.locked/,
  );
});
