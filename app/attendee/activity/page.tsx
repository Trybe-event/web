import type { Metadata } from "next";

import { AttendeeActivity } from "@/components/attendee/activity";
import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import { Alert, ButtonLink } from "@/components/ui";
import { serverApi } from "@/lib/api/server";
import { requireAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Activity" };

export default async function AttendeeActivityPage() {
  const access = await requireAccount("attendee");
  if ("unavailable" in access) return <WorkspaceUnavailable type="attendee" />;
  const { data } = await (
    await serverApi()
  )
    .GET("/me/activity", { signal: AbortSignal.timeout(10000) })
    .catch(() => ({ data: undefined }));
  const events = (data?.events ?? [])
    .filter((e) => e.membership_status === "active" && e.slug)
    .map((e) => ({ slug: e.slug as string, name: e.name }));
  return (
    <WorkspaceShell
      type="attendee"
      attendeeAccount={access.account}
      events={events}
    >
      {data ? (
        <AttendeeActivity
          events={data.events}
          totals={data.totals}
          now={new Date()}
        />
      ) : (
        <Alert>
          Your activity could not be loaded.{" "}
          <ButtonLink href="/attendee/activity" variant="secondary">
            Try again
          </ButtonLink>
        </Alert>
      )}
    </WorkspaceShell>
  );
}
