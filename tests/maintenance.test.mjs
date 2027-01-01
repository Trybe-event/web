// The maintenance countdown, and what the banner says before and during it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
function compile(file, dependencies = {}) {
  const javascript = ts.transpileModule(
    readFileSync(new URL(file, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${javascript}\n})`)(
    (name) => dependencies[name] ?? require(name),
    loaded,
    loaded.exports,
  );
  return loaded.exports;
}

const lib = compile("../lib/maintenance.ts");
const minute = 60_000;
const hour = 60 * minute;

test("the countdown reads like a clock, and never goes below zero", () => {
  assert.equal(lib.countdown(hour - 48_000), "59:12");
  assert.equal(lib.countdown(hour + 5 * minute + 9000), "1:05:09");
  assert.equal(lib.countdown(900), "00:01");
  assert.equal(lib.countdown(-5000), "00:00");
  assert.equal(lib.countdown(25 * hour), "1 day 1 hour");
  assert.equal(lib.duration(hour), "1 hour");
  assert.equal(lib.duration(90 * minute), "1 hour 30 minutes");
  assert.equal(lib.duration(1000), "1 minute");
});

test("the banner counts down, closes, and promises no time once it has passed", () => {
  const { PlatformBanner } = compile("../components/platform-banner.tsx", {
    "@/lib/api/client": {},
    "@/lib/live-events": {},
    "@/lib/maintenance": lib,
    "@/lib/use-now": { useNow: (now) => now },
  });
  const start = Date.parse("2027-01-02T10:00:00Z");
  const page = (now, platform = {}) =>
    renderToStaticMarkup(
      createElement(PlatformBanner, {
        now,
        initial: {
          banner: null,
          maintenance: {
            message: "Network upgrade.",
            starts_at: "2027-01-02T10:00:00Z",
            ends_at: "2027-01-02T12:00:00Z",
          },
          ...platform,
        },
      }),
    );
  assert.match(
    page(start - hour),
    /closes for maintenance in .*1:00:00.*for about 2 hours/,
  );
  assert.match(page(start), /Trybe is closed.*reopen in 2 hours/);
  assert.match(page(start + 3 * hour), /Trybe is closed.*reopen soon/);
  assert.match(page(start, { banner: "Hello" }), /Trybe is closed.*Hello/);
  assert.equal(page(start, { maintenance: null }), "");
});
