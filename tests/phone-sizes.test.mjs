import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(
  new URL("../app/globals.css", import.meta.url),
  "utf8",
);
const phone = css.slice(css.indexOf("@media (max-width: 640px)"));

// What `clamp(px, rem + vw, rem)` or `clamp(px, vw, px)` comes to on a screen.
function size(name, width, root = 16) {
  const [, args] = phone.match(new RegExp(`--${name}: clamp\\(([^)]+)\\)`));
  const px = (term) =>
    term.split("+").reduce((sum, part) => {
      const value = parseFloat(part);
      if (part.includes("rem")) return sum + value * root;
      return sum + (part.includes("vw") ? (value * width) / 100 : value);
    }, 0);
  const [least, wanted, most] = args.split(",").map(px);
  return Math.max(least, Math.min(wanted, most));
}

test("phone sizes shrink with the screen and match the usual size from 375px", () => {
  const normal = (name) =>
    parseFloat(css.match(new RegExp(`--${name}: ([\\d.]+)rem;`))[1]) * 16;
  const names = ["sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl"];
  for (const name of ["spacing", ...names.map((n) => `text-${n}`)]) {
    assert.ok(size(name, 320) < normal(name), `${name} is smaller at 320px`);
    assert.ok(Math.abs(size(name, 375) - normal(name)) < 0.1, `${name} at 375`);
    assert.ok(Math.abs(size(name, 640) - normal(name)) < 0.1, `${name} at 640`);
  }
});

test("a larger text setting makes text larger but not the space around it", () => {
  assert.ok(size("text-sm", 375, 32) > size("text-sm", 375) * 1.45);
  assert.equal(size("spacing", 375, 32), size("spacing", 375));
});

test("sizes written in pixels follow the phone too", () => {
  const fixed = css
    .split(/\r?\n/)
    .filter((line) =>
      /^\s*font-size:.*(?<![\d.])(1[1-9]|[2-9]\d)px/.test(line),
    );
  assert.deepEqual(fixed, []);
});

test("text written in pixels grows with the person's setting like the rest", () => {
  assert.ok(Math.abs(size("text-px", 375) - 1) < 0.01);
  assert.ok(size("text-px", 320) < 0.95);
  assert.ok(size("text-px", 375, 24) > 1.2);
});
