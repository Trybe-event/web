import "server-only";

import { notFound, redirect } from "next/navigation";
import { serverApi } from "./api/server";
import { getSession } from "./session";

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

export async function loadReports(cursor?: string) {
  if (!(await requireAdministrator())) return { kind: "unavailable" } as const;
  if (cursor && cursor.length > 2000) notFound();
  try {
    const result = await (
      await serverApi()
    ).GET("/admin/reports", {
      params: { query: cursor ? { cursor } : {} },
      signal: AbortSignal.timeout(8000),
    });
    if (result.response.ok && result.data)
      return { kind: "loaded", queue: result.data } as const;
  } catch {}
  return { kind: "unavailable" } as const;
}

export async function loadReport(reportId: string) {
  if (!(await requireAdministrator())) return { kind: "unavailable" } as const;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(reportId))
    notFound();
  try {
    const result = await (
      await serverApi()
    ).GET("/admin/reports/{reportId}", {
      params: { path: { reportId } },
      signal: AbortSignal.timeout(8000),
    });
    if (result.response.ok && result.data)
      return { kind: "loaded", report: result.data } as const;
    if (result.response.status === 404) return { kind: "not_found" } as const;
  } catch {}
  return { kind: "unavailable" } as const;
}
