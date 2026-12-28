import type { Metadata } from "next";

import { Day, DecisionsCard, ReportsCard } from "@/components/admin/history";
import { VerificationCard } from "@/components/admin/verification-card";
import { Alert, Badge, ButtonLink } from "@/components/ui";
import { loadUser } from "@/lib/admin";
import { AccountAction } from "./account-action";

export const metadata: Metadata = { title: "User" };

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
  const { user, verification, reports, actions } = detail;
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

      {verification && <VerificationCard verification={verification} />}
      {user.type === "attendee" && (
        <ReportsCard title="Reports about this person" reports={reports} />
      )}
      <DecisionsCard actions={actions} />
    </section>
  );
}
