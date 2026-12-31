import type { Metadata } from "next";
import { OrganizerAudience } from "@/components/organizer/workspace-sections";
import { serverApi } from "@/lib/api/server";
import { Card, Alert } from "@/components/ui";
import { RetryDashboard } from "@/components/organizer/retry-dashboard";
import { loadOwnedEvent } from "@/lib/organizer-event";
import { requireRole } from "@/lib/session";
import { loadOrganizerEvents } from "@/lib/organizer-dashboard";
import { CheckInDesk } from "@/components/organizer/check-in-desk";
import { HelperLinks } from "@/components/organizer/helper-links";
export const metadata: Metadata = { title: "Event attendance" };
export default async function EventAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const owned = await loadOwnedEvent(id);
  if (!owned) return null;
  requireRole(owned.account, "admin");
  const { event } = owned;
  const [events, registrations] = await Promise.all([
    loadOrganizerEvents(),
    (async () => {
      try {
        const api = await serverApi();
        const { data, response } = await api.GET("/organizer/registrations", {
          params: { query: { event_id: id } },
          signal: AbortSignal.timeout(8000),
        });
        return response.ok && data ? data.items : null;
      } catch {
        return null;
      }
    })(),
  ]);
  const summary = events?.find((event) => event.id === id);
  return (
    <div className="space-y-6">
      <header className="organizer-event-heading">
        <div>
          <h1>Attendance</h1>
          <p>Keep track of registrations for your event.</p>
        </div>
      </header>
      {/* The desk comes first, so a long registration list never pushes the
          scanner down the page during check-in. */}
      {event.checkin_enabled && (
        <>
          <CheckInDesk
            eventId={id}
            timezone={event.timezone || "UTC"}
            registrations={registrations ?? []}
          />
          <HelperLinks eventId={id} />
        </>
      )}
      <Card className="organizer-event-stat">
        <span>Registered attendees</span>
        <strong>
          {summary ? summary.registrations.toLocaleString("en") : "Unavailable"}
        </strong>
        <p>People who confirmed joining this event.</p>
      </Card>
      {!summary && (
        <Alert>
          Registrations could not be loaded. <RetryDashboard />
        </Alert>
      )}
      <OrganizerAudience initial={registrations} scopeEventId={id} />
      {!event.checkin_enabled && (
        <p className="text-xs text-muted">
          Check-in is off for this event. Turn it on in Edit event, on the
          Registration step, to give admitted attendees an entry pass and check
          them in here.
        </p>
      )}
    </div>
  );
}
