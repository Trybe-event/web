import type { Metadata } from "next";
import Link from "next/link";

import { Alert, Badge, ButtonLink, Card } from "@/components/ui";
import { loadUser } from "@/lib/admin";
import { DECISION_LABELS } from "@/lib/admin-reports";
import { AccountAction } from "./account-action";

export const metadata: Metadata = { title: "User" };

function Day({ at }: { at: string }) {
  return (
    <time dateTime={at}>
      {new Date(at).toLocaleDateString("en-GB", {
        dateStyle: "medium",
        timeZone: "UTC",
      })}
    </time>
  );
}

export default async function UserPage({
  params,
}: {
  params: Promise<{ accountId: string }>;
}) {
  const detail = await loadUser((await params).accountId);
  if (!detail)
    return (
      <Alert>
        This account could not be loaded.{" "}
        <ButtonLink href="/admin/users">Back to users</ButtonLink>
      </Alert>
    );
  const { user, reports, actions } = detail;
  return (
    <section className="space-y-4 py-6" aria-labelledby="user-heading">
      <ButtonLink href="/admin/users" variant="secondary">
        Back to users
      </ButtonLink>
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1
            id="user-heading"
            className="break-words font-display text-3xl font-bold"
          >
            {user.full_name}
          </h1>
          <p className="text-muted">
            {user.type === "organizer"
              ? `Organizer · ${user.organization}`
              : "Attendee"}{" "}
            · joined <Day at={user.created_at} />
          </p>
        </div>
        <Badge tone={user.status === "suspended" ? "danger" : "neutral"}>
          {user.status === "suspended" ? "Suspended" : "Active"}
        </Badge>
        <AccountAction user={user} />
      </header>

      {user.type === "attendee" && (
        <Card aria-labelledby="user-reports">
          <h2 id="user-reports" className="text-lg font-bold">
            Reports about this person
          </h2>
          {reports.length === 0 ? (
            <p className="mt-2 text-sm text-muted">None.</p>
          ) : (
            <ul className="mt-2">
              {reports.map((report) => (
                <li key={report.id} className="border-t border-line">
                  <Link
                    href={`/admin/reports/${report.id}`}
                    className="flex min-h-11 flex-wrap items-center gap-3 py-2 text-sm"
                  >
                    <span className="flex-1 font-semibold capitalize">
                      {report.reason}
                    </span>
                    <span className="text-muted">
                      <Day at={report.created_at} />
                    </span>
                    <Badge>{report.status}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card aria-labelledby="user-decisions">
        <h2 id="user-decisions" className="text-lg font-bold">
          Decisions
        </h2>
        {actions.length === 0 ? (
          <p className="mt-2 text-sm text-muted">None yet.</p>
        ) : (
          <ol className="mt-2">
            {actions.map((action) => (
              <li
                key={action.created_at + action.action}
                className="border-t border-line py-3 text-sm"
              >
                <p className="font-semibold">
                  {DECISION_LABELS[action.action]}
                </p>
                <p className="whitespace-pre-wrap break-words">
                  {action.reason}
                </p>
                <p className="text-xs text-muted">
                  <Day at={action.created_at} /> · {action.admin_name}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </section>
  );
}
