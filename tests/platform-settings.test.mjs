// Platform settings: what every page reads, the paused sign-up page, and saving.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
// The same copy the compiled form uses.
const { FormProvider, useForm } = require("react-hook-form");
function compile(file, dependencies = {}, globals = {}) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${javascript}\n})`, {
    AbortSignal,
    ...globals,
  })((name) => dependencies[name] ?? require(name), loaded, loaded.exports);
  return loaded.exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("pages read the platform state, and carry on when the API is down", async () => {
  const state = { banner: "Hi", signups_open: false, categories: ["Music"] };
  const calls = [];
  const load = (fetch) =>
    compile(
      "../lib/platform.ts",
      {
        "server-only": {},
        "./api/server": {
          apiBaseUrl: () => "http://api",
          proxyHeaders: () => ({ "X-Trybe-Proxy-Secret": "s" }),
        },
      },
      { fetch },
    ).loadPlatform();
  assert.deepEqual(
    await load(async (...call) => {
      calls.push(call);
      return { ok: true, json: async () => state };
    }),
    state,
  );
  assert.equal(calls[0][0], "http://api/platform");
  assert.deepEqual(plain(calls[0][1].next), {
    revalidate: 60,
    tags: ["platform"],
  });
  const open = {
    banner: null,
    signups_open: true,
    categories: [],
    maintenance: null,
  };
  assert.deepEqual(plain(await load(async () => ({ ok: false }))), open);
  assert.deepEqual(
    plain(
      await load(async () => {
        throw new Error("down");
      }),
    ),
    open,
  );
});

test("a paused sign-up page offers no form, except to invited teammates", async () => {
  const { AuthPage } = compile("../components/auth/auth-page.tsx", {
    "next/navigation": {},
    "next/link": { default: ({ children }) => children, __esModule: true },
    "@/lib/account": compile("../lib/account.ts"),
    "@/lib/routes": compile("../lib/routes.ts"),
    "@/lib/platform": { loadPlatform: async () => ({ signups_open: false }) },
    "@/lib/session": { getSession: async () => ({ kind: "signed-out" }) },
    "./auth-form": { AuthForm: () => "FORM" },
    "./auth-shell": { AuthShell: ({ children }) => children },
    "@/components/legal/legal-notice": { TermsConsent: () => null },
  });
  const page = async (props) => renderToStaticMarkup(await AuthPage(props));
  for (const type of ["attendee", "organizer"]) {
    const html = await page({ type, mode: "sign-up" });
    assert.match(html, /New sign-ups are paused/);
    assert.doesNotMatch(html, /FORM/);
    assert.match(await page({ type, mode: "sign-in" }), /FORM/);
  }
  assert.match(
    await page({
      type: "organizer",
      mode: "sign-up",
      inviteId: "0b8f6c1e-3a52-4d0c-9c39-6f1f0d0a7b11",
    }),
    /FORM/,
  );
});

test("saving refreshes the pages only when the API accepted it", async () => {
  const refreshed = [];
  const save = (result) =>
    compile("../app/admin/(workspace)/settings/actions.ts", {
      "next/cache": { updateTag: (tag) => refreshed.push(tag) },
      "@/lib/api/client": {
        fieldErrors: (error) => error?.fields ?? {},
        errorMessage: (error, fallback) => error?.message ?? fallback,
      },
      "@/lib/api/server": { serverApi: async () => ({ PATCH: result }) },
      "@/lib/platform": { PLATFORM_TAG: "platform" },
    }).saveSettings({ version: 1 });
  assert.equal(
    await save(async () => ({
      error: { message: "Invalid.", fields: { banner: "Too long." } },
    })),
    "Too long.",
  );
  assert.equal(
    await save(async () => ({ error: { message: "Someone else changed." } })),
    "Someone else changed.",
  );
  assert.match(
    await save(async () => {
      throw new Error("down");
    }),
    /wasn't saved/,
  );
  assert.deepEqual(refreshed, []);
  assert.equal(await save(async () => ({ data: {} })), undefined);
  assert.deepEqual(refreshed, ["platform"]);
});

test("the event form offers the platform's categories and keeps one that was removed", () => {
  const plainInput = () => null;
  const { EventDetails } = compile("../components/organizer/event-fields.tsx", {
    "@/components/ui": {
      Alert: plainInput,
      Button: plainInput,
      Input: plainInput,
      TagInput: plainInput,
      Textarea: plainInput,
      Field: ({ children }) =>
        typeof children === "function" ? children({}) : children,
      Select: ({ value, onChange, children }) =>
        createElement("select", { value, onChange }, children),
    },
    "@/lib/api/client": {},
    "@/lib/event-time": {},
    "./event-editor-context": {
      useEventEditor: () => ({ setSectionBusy() {} }),
    },
  });
  const Form = ({ category }) =>
    createElement(
      FormProvider,
      useForm({ defaultValues: { category } }),
      createElement(EventDetails, { categories: ["Music", "Tech"] }),
    );
  const options = (category) =>
    [
      ...renderToStaticMarkup(createElement(Form, { category })).matchAll(
        /<option value="([^"]*)"( selected="")?>/g,
      ),
    ].map(([, value, selected]) => (selected ? `*${value}` : value));
  assert.deepEqual(options(null), ["*", "Music", "Tech"]);
  assert.deepEqual(options("Tech"), ["", "Music", "*Tech"]);
  assert.deepEqual(options("Opera"), ["", "*Opera", "Music", "Tech"]);
});
