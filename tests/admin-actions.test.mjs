import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

function loadModule(relative, dependencies = {}) {
  const javascript = ts.transpileModule(
    fs.readFileSync(new URL(relative, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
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

function harness(post) {
  const slots = [];
  let index = 0,
    refreshes = 0;
  const calls = [];
  const hooks = {
    useState(initial) {
      const slot = index++;
      if (!(slot in slots))
        slots[slot] = typeof initial === "function" ? initial() : initial;
      return [
        slots[slot],
        (value) => {
          slots[slot] =
            typeof value === "function" ? value(slots[slot]) : value;
        },
      ];
    },
    useRef(initial) {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = { current: initial };
      return slots[slot];
    },
  };
  const policy = loadModule("../lib/admin-reports.ts");
  const { ReportActions } = loadModule(
    "../app/admin/(workspace)/reports/[reportId]/report-actions.tsx",
    {
      react: hooks,
      "next/navigation": { useRouter: () => ({ refresh: () => refreshes++ }) },
      "@/components/ui": Object.fromEntries(
        [
          "Alert",
          "Button",
          "Card",
          "Dialog",
          "Field",
          "Select",
          "Textarea",
        ].map((name) => [name, name]),
      ),
      "@/lib/admin-reports": policy,
      "@/lib/api/client": {
        api: {
          POST: async (path, options) => {
            calls.push({ path, options });
            return post();
          },
        },
        errorMessage: (error, fallback) => error?.message ?? fallback,
        fieldErrors: () => ({}),
      },
    },
  );
  return {
    calls,
    refreshes: () => refreshes,
    render() {
      index = 0;
      return ReportActions({
        reportId: "report-id",
        reportStatus: "open",
        targetType: "profile",
      });
    },
  };
}

function find(node, type, label) {
  if (!node) return undefined;
  if (Array.isArray(node))
    return node.map((child) => find(child, type, label)).find(Boolean);
  if (typeof node === "function")
    return find(node({ id: "control" }), type, label);
  if (typeof node !== "object") return undefined;
  if (node.type === type && (!label || node.props.children === label))
    return node;
  return (
    find(node.props?.children, type, label) ??
    find(node.props?.actions, type, label)
  );
}
function prepare(access) {
  let tree = access.render();
  find(tree, "Select").props.onChange({ target: { value: "warn" } });
  find(tree, "Textarea").props.onChange({
    target: { value: "  Reviewed evidence  " },
  });
  tree = access.render();
  find(tree, "form").props.onSubmit({ preventDefault() {} });
  return access.render();
}

test("admin routing never adds a public account-registration choice", () => {
  const accounts = loadModule("../lib/account.ts");
  assert.deepEqual(Array.from(accounts.ACCOUNT_TYPES), [
    "organizer",
    "attendee",
  ]);
  assert.equal(accounts.isAccountType("admin"), false);
  assert.equal(accounts.workspacePath("admin"), "/admin");
});

test("moderation posts only after reason review and explicit confirmation, once while pending", async () => {
  let complete;
  const access = harness(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const tree = prepare(access);
  assert.equal(access.calls.length, 0);
  const confirm = find(tree, "Button", "Confirm action").props.onClick;
  const first = confirm();
  await confirm();
  assert.equal(access.calls.length, 1);
  assert.equal(access.calls[0].path, "/admin/reports/{reportId}/actions");
  assert.equal(access.calls[0].options.params.path.reportId, "report-id");
  assert.equal(access.calls[0].options.body.reason, "Reviewed evidence");
  assert.equal(access.calls[0].options.body.action, "warn");
  complete({ response: { ok: true }, data: { status: "actioned" } });
  await first;
  assert.equal(access.refreshes(), 1);
  assert.equal(find(access.render(), "Dialog").props.open, false);
});

test("an uncertain moderation response requires reload instead of another submission", async () => {
  const access = harness(() => {
    throw new Error("offline after submission");
  });
  const tree = prepare(access);
  await find(tree, "Button", "Confirm action").props.onClick();
  const after = access.render();
  assert.equal(find(after, "Button", "Review action").props.disabled, true);
  assert.ok(find(after, "Button", "Reload report before another action"));
  find(after, "form").props.onSubmit({ preventDefault() {} });
  assert.equal(access.calls.length, 1);
  assert.equal(access.refreshes(), 0);
});

// Renders a decision button through the ReasonAction dialog it hands its props to.
function reasonHarness(name, file, props, response) {
  const slots = [];
  let index = 0;
  const calls = [];
  const shared = {
    react: {
      useId: () => "form",
      useState(initial) {
        const slot = index++;
        if (!(slot in slots)) slots[slot] = initial;
        return [slots[slot], (value) => (slots[slot] = value)];
      },
    },
    "next/navigation": {
      useRouter: () => ({ refresh: () => calls.push("refresh") }),
    },
    "@/components/ui": Object.fromEntries(
      ["Alert", "Badge", "Button", "Card", "Dialog", "Field", "Textarea"].map(
        (n) => [n, n],
      ),
    ),
    "@/components/organizer/verification": {
      VerificationDetails: "VerificationDetails",
    },
    "@/lib/verification": loadModule("../lib/verification.ts"),
    "@/lib/api/client": {
      api: {
        POST: async (path, options) => {
          calls.push(options.body);
          return response;
        },
      },
      errorMessage: (error, fallback) => error?.message ?? fallback,
      fieldErrors: () => ({}),
    },
  };
  const { ReasonAction } = loadModule(
    "../components/admin/reason-action.tsx",
    shared,
  );
  const wrapper = loadModule(file, {
    ...shared,
    "@/components/admin/reason-action": { ReasonAction: "ReasonAction" },
  })[name];
  const outer = () => {
    index = 0;
    return wrapper(props);
  };
  const render = () => {
    const tree = outer();
    const dialog =
      tree.type === "ReasonAction" ? tree : find(tree, "ReasonAction");
    return ReasonAction(dialog.props);
  };
  const submit = () =>
    find(render(), "form").props.onSubmit({ preventDefault() {} });
  const write = (value) =>
    find(render(), "Textarea").props.onChange({ target: { value } });
  return { calls, outer, render, submit, write };
}

const accountHarness = (status, response) =>
  reasonHarness(
    "AccountAction",
    "../app/admin/(workspace)/users/[accountId]/account-action.tsx",
    { user: { id: "u1", type: "attendee", full_name: "Tomi", status } },
    response,
  );

const eventHarness = (event, canFeature = false) =>
  reasonHarness(
    "EventActions",
    "../app/admin/(workspace)/events/[eventId]/event-actions.tsx",
    { event: { id: "e1", name: "DevFest", ...event }, canFeature },
    { response: { ok: true } },
  );

test("an account is suspended or restored only with a reason", async () => {
  for (const [status, action] of [
    ["active", "suspend"],
    ["suspended", "restore"],
  ]) {
    const access = accountHarness(status, { response: { ok: true } });
    await access.submit();
    assert.equal(access.calls.length, 0);
    access.write("  Checked  ");
    await access.submit();
    assert.equal(
      JSON.stringify(access.calls),
      JSON.stringify([{ action, reason: "Checked" }, "refresh"]),
    );
  }
});

test("a refused account action says why and reloads the account", async () => {
  const access = accountHarness("active", {
    response: { ok: false, status: 409 },
    error: { message: "This account is already suspended." },
  });
  access.write("Spam");
  await access.submit();
  assert.ok(
    find(access.render(), "Alert", "This account is already suspended."),
  );
  assert.equal(access.calls.at(-1), "refresh");
});

test("an event is taken down or put back only with a reason", async () => {
  for (const [status, action] of [
    ["published", "take_down"],
    ["taken_down", "put_back"],
  ]) {
    const access = eventHarness({ status });
    await access.submit();
    assert.equal(access.calls.length, 0);
    access.write("Checked");
    await access.submit();
    assert.equal(
      JSON.stringify(access.calls),
      JSON.stringify([{ action, reason: "Checked" }, "refresh"]),
    );
  }
});

test("featuring is offered only when it can work, and needs no reason", async () => {
  assert.equal(
    find(eventHarness({ status: "ended" }).outer(), "Button", "Feature"),
    undefined,
  );
  const off = eventHarness({ status: "published" }, true);
  await find(off.outer(), "Button", "Feature").props.onClick();
  assert.equal(JSON.stringify(off.calls), '[{"action":"feature"},"refresh"]');
  const on = eventHarness({ status: "published", featured: true });
  await find(on.outer(), "Button", "Stop featuring").props.onClick();
  assert.equal(JSON.stringify(on.calls), '[{"action":"unfeature"},"refresh"]');
});

test("an event can be taken down, and people cannot", () => {
  const { actionsFor } = loadModule("../lib/admin-reports.ts");
  assert.equal(actionsFor("event").join(), "dismiss,take_down");
  for (const type of ["profile", "message", "conversation"])
    assert.ok(!actionsFor(type).includes("take_down"));
});

function reportHarness(response) {
  const slots = [];
  let index = 0;
  const calls = [];
  const { ReportDialog } = loadModule(
    "../components/safety/report-dialog.tsx",
    {
      react: {
        useState(initial) {
          const slot = index++;
          if (!(slot in slots)) slots[slot] = initial;
          return [slots[slot], (value) => (slots[slot] = value)];
        },
      },
      "lucide-react": { Flag: "Flag" },
      "@/components/ui": Object.fromEntries(
        ["Alert", "Button", "Dialog", "Field", "Select", "Textarea"].map(
          (n) => [n, n],
        ),
      ),
      "@/lib/reports": loadModule("../lib/reports.ts"),
      "@/lib/api/client": {
        api: {
          POST: async (path, options) => {
            calls.push({ path, body: options.body });
            return response;
          },
        },
        errorMessage: (error, fallback) => error?.message ?? fallback,
        fieldErrors: () => ({}),
      },
    },
  );
  const render = () => {
    index = 0;
    return ReportDialog({
      target: { type: "message", id: "m1", title: "Report this message?" },
      onClose() {},
    });
  };
  const submit = () =>
    find(render(), "form").props.onSubmit({ preventDefault() {} });
  return { calls, render, submit };
}

test("a report needs a reason, names its target and confirms once sent", async () => {
  const access = reportHarness({ response: { ok: true } });
  await access.submit();
  assert.equal(access.calls.length, 0);
  find(access.render(), "Select").props.onChange({ target: { value: "scam" } });
  await access.submit();
  assert.equal(
    JSON.stringify(access.calls),
    '[{"path":"/reports","body":{"target_type":"message","target_id":"m1","reason":"scam"}}]',
  );
  assert.equal(find(access.render(), "form"), undefined);
  assert.ok(find(access.render(), "Button", "Done"));
});

test("a report that fails stays open and says so", async () => {
  const access = reportHarness({ response: { ok: false }, error: {} });
  find(access.render(), "Select").props.onChange({ target: { value: "spam" } });
  await access.submit();
  assert.ok(
    find(access.render(), "Alert", "The report wasn't sent. Try again."),
  );
});

const verificationHarness = (status) =>
  reasonHarness(
    "VerificationCard",
    "../components/admin/verification-card.tsx",
    { verification: { id: "v1", legal_name: "DevFest Ltd", status } },
    { response: { ok: true } },
  );

test("business details are decided only with a reason, and only as their state allows", async () => {
  for (const [status, action] of [
    ["pending", "verify"],
    ["approved", "withdraw_verification"],
  ]) {
    const access = verificationHarness(status);
    await access.submit();
    assert.equal(access.calls.length, 0);
    access.write("Checked");
    await access.submit();
    assert.equal(
      JSON.stringify(access.calls),
      JSON.stringify([{ action, reason: "Checked" }, "refresh"]),
    );
  }
  assert.equal(
    find(verificationHarness("declined").outer(), "ReasonAction"),
    undefined,
  );
});

test("several reason boxes on a page never share a form", () => {
  assert.match(
    fs.readFileSync(
      new URL("../components/admin/reason-action.tsx", import.meta.url),
      "utf8",
    ),
    /form=\{formId\}[\s\S]*id=\{formId\}/,
  );
});

test("an organizer's card shows the form until details are sent, then where they stand", () => {
  const slots = [];
  let index = 0;
  const { OrganizerVerification } = loadModule(
    "../components/organizer/verification.tsx",
    {
      react: {
        useState(initial) {
          const slot = index++;
          if (!(slot in slots)) slots[slot] = initial;
          return [slots[slot], (value) => (slots[slot] = value)];
        },
      },
      "@/components/ui": Object.fromEntries(
        ["Alert", "Badge", "Button", "Card"].map((n) => [n, n]),
      ),
      "@/lib/verification": loadModule("../lib/verification.ts"),
      "@/lib/api/client": {},
    },
  );
  const render = () => {
    index = 0;
    return OrganizerVerification({ initial: null });
  };
  const child = (tree, name) =>
    Array.isArray(tree)
      ? tree.map((node) => child(node, name)).find(Boolean)
      : tree?.type?.name === name
        ? tree
        : tree?.props && child(tree.props.children, name);
  const form = child(render(), "DetailsForm");
  assert.equal(form.props.onCancel, undefined);
  form.props.onSent({ id: "v1", status: "pending" });
  assert.ok(!child(render(), "DetailsForm"));
  assert.ok(find(render(), "Badge", "Waiting for verification"));
  assert.ok(find(render(), "Button", "Change details"));
});
