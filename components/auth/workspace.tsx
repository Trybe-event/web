import Link from "next/link";
import type { ReactNode } from "react";

import { VisitTracker } from "@/components/activity/visit-tracker";
import { RelevancePrompt } from "@/components/feedback/relevance-prompt";
import { MessageAlert } from "@/components/messaging/message-alert";
import { OrganizerWorkspaceShell } from "@/components/organizer/workspace-shell";
import { AttendeeWorkspaceShell } from "@/components/attendee/workspace-shell";
import { type AccountType, workspacePath } from "@/lib/account";
import { hasRole, type OrganizerRole } from "@/lib/team";

import type { EventOption } from "@/lib/events";

// WorkspaceShell is the header and frame shared by organizer and attendee workspaces.
// Attendee pages pass the memberships from GET /me/events, which renders the event
// switcher (web#9) under the header.
export function WorkspaceShell({
  type,
  events,
  activeSlug,
  organizerAccount,
  organizerEvent,
  attendeeAccount,
  children,
}: {
  type: AccountType;
  attendeeAccount?: { full_name: string };
  events?: EventOption[];
  activeSlug?: string;
  organizerAccount?: {
    full_name: string;
    organization?: string | null;
    role?: OrganizerRole;
  };
  organizerEvent?: {
    id: string;
    name?: string | null;
    status: "draft" | "published" | "ended";
  };
  children: ReactNode;
}) {
  if (type === "organizer") {
    return (
      <OrganizerWorkspaceShell
        event={organizerEvent}
        businessName={organizerAccount?.organization?.trim() || "Your business"}
        personName={organizerAccount?.full_name?.trim() || "Your account"}
        role={organizerAccount?.role}
      >
        {organizerAccount && hasRole(organizerAccount, "admin") && (
          <VisitTracker />
        )}
        {children}
      </OrganizerWorkspaceShell>
    );
  }
  return (
    <AttendeeWorkspaceShell
      events={events}
      activeSlug={activeSlug}
      accountName={attendeeAccount?.full_name}
    >
      <RelevancePrompt />
      <VisitTracker />
      <MessageAlert />
      {children}
    </AttendeeWorkspaceShell>
  );
}

export function UnavailableNotice({ href }: { href: string }) {
  return (
    <section className="workspace-welcome notice" role="alert">
      <h1>Your workspace is temporarily unavailable.</h1>
      <p>
        We couldn&apos;t confirm your account. No account details have been
        changed.
      </p>
      <Link href={href}>Try again</Link>
    </section>
  );
}

export function WorkspaceUnavailable({ type }: { type: AccountType }) {
  return (
    <WorkspaceShell type={type}>
      <UnavailableNotice href={workspacePath(type)} />
    </WorkspaceShell>
  );
}
