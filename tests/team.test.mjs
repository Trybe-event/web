import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

async function load(file) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext },
  }).outputText;
  return import(
    `data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`
  );
}
const { hasRole, helperLink } = await load("../lib/team.ts");
const { parseTeamParam, withTeamParam } = await load("../lib/routes.ts");
const { authenticationDestination } = await load("../lib/auth-flow.ts");
const { describe } = await load("../lib/activity-log.ts");
const invite = "0b8f6c1e-3a52-4d0c-9c39-6f1f0d0a7b11";

test("each role reaches its own pages and none above it", () => {
  const allowed = (role) =>
    ["viewer", "admin", "owner"].filter((least) => hasRole({ role }, least));
  assert.deepEqual(allowed("owner"), ["viewer", "admin", "owner"]);
  assert.deepEqual(allowed("admin"), ["viewer", "admin"]);
  assert.deepEqual(allowed("viewer"), ["viewer"]);
  assert.deepEqual(allowed(undefined), []);
});

test("the helper token stays after #, so it is never sent to a server", () => {
  const url = new URL(helperLink("https://trybe.test", "secret"));
  assert.equal(url.hash, "#secret");
  assert.equal(url.pathname + url.search, "/check-in");
});

test("an invitation survives sign-in and sign-up, and nothing else does", () => {
  assert.equal(parseTeamParam(invite), invite);
  for (const bad of [undefined, "", [invite], "//evil.test", `${invite}/x`])
    assert.equal(parseTeamParam(bad), undefined);
  assert.equal(
    withTeamParam("/organizer/sign-in?refused=1", invite),
    `/organizer/sign-in?refused=1&team=${invite}`,
  );
  for (const signingUp of [true, false])
    assert.equal(
      authenticationDestination(
        "/organizer",
        signingUp,
        false,
        undefined,
        invite,
      ),
      `/team/${invite}`,
    );
  assert.throws(() =>
    authenticationDestination("/attendee", true, false, undefined, invite),
  );
  assert.throws(() =>
    authenticationDestination("/organizer", true, false, undefined, "//evil"),
  );
});

test("the activity log names team changes and the helper link used", () => {
  const entry = (action, detail) => describe({ action, detail });
  assert.equal(
    entry("team.invited", { role: "admin" }).title,
    "Invited an admin to the team",
  );
  assert.equal(
    entry("team.joined", { role: "viewer" }).title,
    "Joined the team as a viewer",
  );
  assert.match(
    entry("event.checked_in", { scanner: "Main entrance" }).meta,
    /Main entrance/,
  );
});
