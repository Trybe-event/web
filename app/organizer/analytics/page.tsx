import type { Metadata } from "next";

import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import { OrganizerAnalyticsView } from "@/components/organizer/overview-analytics";
import { RetryDashboard } from "@/components/organizer/retry-dashboard";
import { Alert } from "@/components/ui";
import { loadOrganizerAnalytics } from "@/lib/organizer-dashboard";
import { requireAccount } from "@/lib/session";
import { hasRole } from "@/lib/team";

export const metadata: Metadata = { title: "Analytics" };

export default async function OrganizerAnalyticsPage() {
  const access = await requireAccount("organizer");
  if ("unavailable" in access) return <WorkspaceUnavailable type="organizer" />;
  const analytics = await loadOrganizerAnalytics();
  return (
    <WorkspaceShell type="organizer" organizerAccount={access.account}>
      {analytics ? (
        <OrganizerAnalyticsView
          canCreate={hasRole(access.account, "admin")}
          events={analytics.events}
          attendees={analytics.attendees}
        />
      ) : (
        <Alert>
          Analytics could not be loaded. <RetryDashboard />
        </Alert>
      )}
    </WorkspaceShell>
  );
}
