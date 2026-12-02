import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function deletionHarness(deleteAccount) {
  const state = [];
  const requests = [];
  const navigations = [];
  let hookIndex = 0;
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
    react: {
      useEffect() {},
      useState(initial) {
        const index = hookIndex++;
        if (!(index in state)) state[index] = initial;
        return [
          state[index],
          (value) => {
            state[index] = value;
          },
        ];
      },
      useRef(initial) {
        const index = hookIndex++;
        if (!(index in state)) state[index] = { current: initial };
        return state[index];
      },
    },
    "next/navigation": {
      useRouter: () => ({ replace: (path) => navigations.push(path) }),
    },
    "@/components/ui": Object.fromEntries(
      ["Alert", "Button", "Card", "Dialog", "Field", "Input"].map((name) => [
        name,
        name,
      ]),
    ),
    "@/lib/api/client": {
      api: {
        DELETE: async (path) => {
          requests.push(path);
          return deleteAccount();
        },
      },
      errorMessage: () => "Deletion failed. Try again.",
    },
    "@/components/auth/sign-out": { SignOut: "SignOut" },
    "@/components/auth/signed-in-devices": {
      SignedInDevices: "SignedInDevices",
    },
    "lucide-react": { ChevronLeft: "ChevronLeft" },
    "next/link": { default: "Link" },
  };
  const javascript = ts.transpileModule(
    readFileSync(
      new URL("../components/attendee/account-actions.tsx", import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${javascript}\n})`, {
    AbortSignal,
  })(
    (name) => {
      if (!(name in dependencies)) throw new Error(name);
      return dependencies[name];
    },
    loaded,
    loaded.exports,
  );
  function nodes(value) {
    if (Array.isArray(value)) return value.flatMap(nodes);
    if (!value || typeof value !== "object") return [];
    return [
      value,
      ...nodes(value.props?.children),
      ...nodes(value.props?.actions),
    ];
  }
  function render() {
    hookIndex = 0;
    return nodes(loaded.exports.AccountActions());
  }
  function find(type, text) {
    const result = render().find(
      (node) =>
        node.type === type &&
        (text === undefined || node.props.children === text),
    );
    assert.ok(result, `${type} ${text ?? ""} exists`);
    return result.props;
  }
  function enterPhrase(value) {
    find("Field")
      .children({ id: "confirmation" })
      .props.onChange({ target: { value } });
  }
  function begin() {
    find("button", "Delete account").onClick();
    find("Button", "Continue").onClick();
  }
  function openReview() {
    begin();
    enterPhrase("DELETE MY ACCOUNT");
    find("Button", "Review deletion").onClick();
  }
  return {
    find,
    render,
    begin,
    enterPhrase,
    openReview,
    requests,
    navigations,
  };
}

test("account deletion explains the loss first, then needs typing and acknowledgment", async () => {
  const harness = deletionHarness(async () => ({ response: { ok: true } }));
  harness.find("button", "Delete account").onClick();
  assert.equal(harness.find("Dialog").title, "Delete your account?");
  assert.ok(
    !harness.render().some((node) => node.type === "Field"),
    "no phrase field before the attendee chooses to continue",
  );
  harness.find("Button", "Continue").onClick();
  assert.equal(harness.find("Button", "Review deletion").disabled, true);
  harness.enterPhrase("delete my account");
  assert.equal(harness.find("Button", "Review deletion").disabled, true);
  harness.enterPhrase("DELETE MY ACCOUNT");
  assert.equal(harness.find("Button", "Review deletion").disabled, false);
  harness.find("Button", "Review deletion").onClick();
  const finalAction = harness.find("Button", "Permanently delete my account");
  assert.equal(finalAction.disabled, true);
  await finalAction.onClick();
  assert.equal(harness.requests.length, 0);
  harness.find("input").onChange({ target: { checked: true } });
  await harness.find("Button", "Permanently delete my account").onClick();
  assert.deepEqual(harness.requests, ["/me"]);
  assert.deepEqual(harness.navigations, ["/attendee/sign-in"]);
});

test("cancel and reopen erase previous consent", () => {
  const harness = deletionHarness(async () => assert.fail("Must not delete"));
  harness.openReview();
  harness.find("input").onChange({ target: { checked: true } });
  harness.find("Button", "Cancel").onClick();
  harness.begin();
  assert.equal(
    harness.find("Field").children({ id: "confirmation" }).props.value,
    "",
  );
  assert.equal(harness.find("Button", "Review deletion").disabled, true);
  assert.equal(harness.requests.length, 0);
});

test("duplicate clicks send one request and failures keep the review available for retry", async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const harness = deletionHarness(() => pending);
  harness.openReview();
  harness.find("input").onChange({ target: { checked: true } });
  const action = harness.find("Button", "Permanently delete my account");
  const first = action.onClick();
  await action.onClick();
  assert.equal(harness.requests.length, 1);
  assert.equal(
    harness.find("Button", "Permanently delete my account").loading,
    true,
  );
  finish({ response: { ok: false }, error: { code: "unavailable" } });
  await first;
  assert.equal(harness.find("Dialog").open, true);
  assert.equal(
    harness.find("Button", "Permanently delete my account").disabled,
    false,
  );
  assert.equal(harness.navigations.length, 0);
});
