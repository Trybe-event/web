import type { Metadata } from "next";

import { ActivityLog } from "@/components/activity/activity-log";
import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import { requireAccount, requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Activity" };

export default async function OrganizerActivityPage() {
  const access = await requireAccount("organizer");
  if ("unavailable" in access) return <WorkspaceUnavailable type="organizer" />;
  requireRole(access.account, "owner");
  return (
    <WorkspaceShell type="organizer" organizerAccount={access.account}>
      <h1 className="sr-only">Activity</h1>
      <ActivityLog viewer="organizer" />
    </WorkspaceShell>
  );
}
