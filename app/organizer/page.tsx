import type { Metadata } from "next";
import { Suspense } from "react";

import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import {
  DashboardLoading,
  OrganizerDashboard,
} from "@/components/organizer/dashboard";
import { ButtonLink } from "@/components/ui";
import { requireAccount } from "@/lib/session";
import { hasRole } from "@/lib/team";

export const metadata: Metadata = { title: "Organizer workspace" };

export default async function OrganizerHome() {
  const accountAccess = await requireAccount("organizer");
  if ("unavailable" in accountAccess)
    return <WorkspaceUnavailable type="organizer" />;
  const canEdit = hasRole(accountAccess.account, "admin");
  return (
    <WorkspaceShell type="organizer" organizerAccount={accountAccess.account}>
      <section className="organizer-section-heading organizer-events-heading">
        <div>
          <h1>My events</h1>
          <p>
            {canEdit
              ? "Create your next gathering and keep your community connected."
              : "See how your team's events are doing."}
          </p>
        </div>
        {canEdit && (
          <div className="organizer-event-actions">
            <ButtonLink variant="secondary" href="/organizer/experiences/new">
              Create experience
            </ButtonLink>
            <ButtonLink href="/organizer/events/new">Create event</ButtonLink>
          </div>
        )}
      </section>
      <Suspense fallback={<DashboardLoading />}>
        <OrganizerDashboard canEdit={canEdit} />
      </Suspense>
    </WorkspaceShell>
  );
}
