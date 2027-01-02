import type { Metadata } from "next";

import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import { UpdateList } from "@/components/updates/update-list";
import { loadUpdates } from "@/lib/platform-updates";
import { requireAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Updates from Trybe" };

export default async function AttendeeUpdatesPage() {
  const access = await requireAccount("attendee");
  if ("unavailable" in access) return <WorkspaceUnavailable type="attendee" />;

  return (
    <WorkspaceShell type="attendee" attendeeAccount={access.account}>
      <h1 className="mt-6 mb-4 font-display text-2xl font-bold">
        Updates from Trybe
      </h1>
      <UpdateList updates={await loadUpdates()} />
    </WorkspaceShell>
  );
}
