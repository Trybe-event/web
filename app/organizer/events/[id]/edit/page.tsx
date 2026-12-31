import { EventBasics, EventDetails } from "@/components/organizer/event-fields";
import { EventForm } from "@/components/organizer/event-form";
import { EventSettings } from "@/components/organizer/event-settings";
import { loadOwnedEvent } from "@/lib/organizer-event";
import { loadPlatform } from "@/lib/platform";
import { requireRole } from "@/lib/session";
import { isDraft } from "@/lib/event-lifecycle";
export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: eventId } = await params;
  const owned = await loadOwnedEvent(eventId);
  if (!owned) return null;
  requireRole(owned.account, "admin");
  const { categories } = await loadPlatform();
  return (
    <>
      <header className="organizer-event-heading">
        <div>
          <h1>{owned.event.name || "Create your event"}</h1>
          <p>
            {isDraft(owned.event)
              ? "Build your invitation, then review and publish."
              : "Manage your event details and program."}
          </p>
        </div>
      </header>
      <EventForm
        organizerId={owned.account.id}
        eventId={eventId}
        basics={<EventBasics />}
        details={<EventDetails categories={categories} />}
        settings={<EventSettings reviewOnly />}
      />
    </>
  );
}
