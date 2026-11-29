import type { Metadata } from "next";

import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { ToastProvider } from "@/components/ui";
import { requireAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Notifications" };

// The organizer's notifications: registration and check-in milestones, new attendee
// questions and the welcome email reminder.
export default async function OrganizerNotificationsPage() {
  const access = await requireAccount("organizer");
  if ("unavailable" in access) return <WorkspaceUnavailable type="organizer" />;
  return (
    <WorkspaceShell type="organizer" organizerAccount={access.account}>
      <ToastProvider>
        <NotificationCenter workspace="organizer" />
      </ToastProvider>
    </WorkspaceShell>
  );
}
