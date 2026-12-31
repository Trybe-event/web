import "server-only";

import { notFound, redirect } from "next/navigation";
import type { paths } from "./api/schema";
import { serverApi } from "./api/server";
import { getSession } from "./session";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// administratorState gates the admin area: anyone signed in who is not an
// administrator gets "not found"; an administrator whose session has not passed
// Trybe's authenticator check is asked for a code, or to add an authenticator, first
// (the API refuses them too).
export async function administratorState(): Promise<
  "allowed" | "challenge" | "setup" | "unavailable"
> {
  const session = await getSession();
  if (session.kind === "signed-out" || session.kind === "unconfigured")
    redirect("/admin/sign-in");
  if (session.kind === "unavailable") return "unavailable";
  if (session.kind !== "bound" || session.account.type !== "admin") notFound();
  const step = session.account.admin_two_step;
  if (step === "verified") return "allowed";
  return step === "challenge" || step === "setup" ? step : "unavailable";
}

// Pages also call this before fetching: layouts can render in parallel with them.
export async function requireAdministrator(): Promise<boolean> {
  return (await administratorState()) === "allowed";
}

type ReportQuery = NonNullable<
  paths["/admin/reports"]["get"]["parameters"]["query"]
>;

export async function loadReports(query: ReportQuery) {
  if (!(await requireAdministrator())) return { kind: "unavailable" } as const;
  try {
    const result = await (
      await serverApi()
    ).GET("/admin/reports", {
      params: { query },
      signal: AbortSignal.timeout(8000),
    });
    if (result.response.ok && result.data)
      return { kind: "loaded", queue: result.data } as const;
  } catch {}
  return { kind: "unavailable" } as const;
}

export async function loadReport(reportId: string) {
  if (!(await requireAdministrator())) return { kind: "unavailable" } as const;
  if (!UUID.test(reportId)) notFound();
  try {
    const result = await (
      await serverApi()
    ).GET("/admin/reports/{reportId}", {
      params: { path: { reportId } },
      signal: AbortSignal.timeout(8000),
    });
    if (result.response.ok && result.data)
      return { kind: "loaded", detail: result.data } as const;
    if (result.response.status === 404) return { kind: "not_found" } as const;
  } catch {}
  return { kind: "unavailable" } as const;
}

type UserQuery = NonNullable<
  paths["/admin/users"]["get"]["parameters"]["query"]
>;

type EventQuery = NonNullable<
  paths["/admin/events"]["get"]["parameters"]["query"]
>;
type RawQuery = Record<string, string | string[] | undefined>;

function param(raw: RawQuery, key: string) {
  const value = raw[key];
  return typeof value === "string" ? value.trim() : "";
}

function searchQuery(raw: RawQuery) {
  const query: { q?: string; cursor?: string } = {};
  const [q, cursor] = [param(raw, "q"), param(raw, "cursor")];
  if (q) query.q = q.slice(0, 100);
  if (cursor && cursor.length <= 2000) query.cursor = cursor;
  return query;
}

// reportQuery opens the queue on what still needs a decision; status=all shows the rest.
export function reportQuery(raw: RawQuery): ReportQuery {
  const { cursor } = searchQuery(raw);
  const query: ReportQuery = cursor ? { cursor } : {};
  const [status, type] = [param(raw, "status"), param(raw, "type")];
  if (status === "actioned" || status === "dismissed") query.status = status;
  else if (status !== "all") query.status = "open";
  if (type === "profile" || type === "message" || type === "event")
    query.type = type;
  return query;
}

// userQuery and eventQuery keep the search parameters the API knows; anything else in the
// address is ignored rather than answered with an error.
export function userQuery(raw: RawQuery): UserQuery {
  const query: UserQuery = searchQuery(raw);
  const [type, status] = [param(raw, "type"), param(raw, "status")];
  if (type === "attendee" || type === "organizer") query.type = type;
  if (
    status === "active" ||
    status === "suspended" ||
    status === "awaiting_verification"
  )
    query.status = status;
  return query;
}

export function eventQuery(raw: RawQuery): EventQuery {
  const query: EventQuery = searchQuery(raw);
  const status = param(raw, "status");
  if (status === "published" || status === "ended" || status === "taken_down")
    query.status = status;
  return query;
}

export async function loadAdminEvents(query: EventQuery) {
  if (!(await requireAdministrator())) return undefined;
  const result = await (
    await serverApi()
  )
    .GET("/admin/events", {
      params: { query },
      signal: AbortSignal.timeout(8000),
    })
    .catch(() => undefined);
  return result?.data;
}

export async function loadAdminEvent(eventId: string) {
  if (!(await requireAdministrator())) return undefined;
  if (!UUID.test(eventId)) notFound();
  const result = await (
    await serverApi()
  )
    .GET("/admin/events/{eventId}", {
      params: { path: { eventId } },
      signal: AbortSignal.timeout(8000),
    })
    .catch(() => undefined);
  if (result?.response.status === 404) notFound();
  return result?.data;
}

export async function loadSettings() {
  if (!(await requireAdministrator())) return undefined;
  const result = await (
    await serverApi()
  )
    .GET("/admin/settings", { signal: AbortSignal.timeout(8000) })
    .catch(() => undefined);
  return result?.data;
}

export async function loadUsers(query: UserQuery) {
  if (!(await requireAdministrator())) return undefined;
  const result = await (
    await serverApi()
  )
    .GET("/admin/users", {
      params: { query },
      signal: AbortSignal.timeout(8000),
    })
    .catch(() => undefined);
  return result?.data;
}

export async function loadUser(accountId: string) {
  if (!(await requireAdministrator())) return undefined;
  if (!UUID.test(accountId)) notFound();
  const result = await (
    await serverApi()
  )
    .GET("/admin/users/{accountId}", {
      params: { path: { accountId } },
      signal: AbortSignal.timeout(8000),
    })
    .catch(() => undefined);
  if (result?.response.status === 404) notFound();
  return result?.data;
}
