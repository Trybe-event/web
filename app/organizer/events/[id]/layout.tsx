import type { ReactNode } from "react";
import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import { Alert } from "@/components/ui";
import { loadOwnedEvent } from "@/lib/organizer-event";

export default async function EventWorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const owned = await loadOwnedEvent(id);
  if (!owned) return <WorkspaceUnavailable type="organizer" />;
  return (
    <WorkspaceShell
      type="organizer"
      organizerAccount={owned.account}
      organizerEvent={owned.event}
    >
      {owned.event.takedown_reason && (
        <Alert>
          <strong>Trybe took this event down.</strong> Nobody else can see it or
          register. You can edit it, but only Trybe can put it back.
          <span className="mt-1 block whitespace-pre-wrap break-words">
            Reason: {owned.event.takedown_reason}
          </span>
        </Alert>
      )}
      {children}
    </WorkspaceShell>
  );
}
