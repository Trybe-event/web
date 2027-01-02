import { NetworkNavigation } from "@/components/attendee/network-navigation";
import { UnavailableNotice, WorkspaceShell } from "@/components/auth/workspace";
import { ChatShell } from "@/components/messaging/chat-shell";
import { requireAccount } from "@/lib/session";

// The guard runs here, before the shell renders, so signed-out visitors are
// redirected before any account-only UI is drawn — same as the profile and
// notification areas.
export default async function InboxLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await requireAccount("attendee");
  return (
    <WorkspaceShell
      type="attendee"
      attendeeAccount={"unavailable" in access ? undefined : access.account}
    >
      {"unavailable" in access ? (
        <UnavailableNotice href="/attendee/inbox" />
      ) : (
        <div className="attendee-network-page pt-4">
          <NetworkNavigation />
          <ChatShell>{children}</ChatShell>
        </div>
      )}
    </WorkspaceShell>
  );
}
