import type { Metadata } from "next";
import { EventSharePanel } from "@/components/organizer/event-share";
import { loadOwnedEvent } from "@/lib/organizer-event";
import { requireRole } from "@/lib/session";
import { isDraft } from "@/lib/event-lifecycle";
export const metadata: Metadata = { title: "Event reach" };
export default async function ShareEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const owned = await loadOwnedEvent(id);
  if (!owned) return null;
  requireRole(owned.account, "admin");
  const { event } = owned;
  return (
    <>
      <header className="organizer-event-heading">
        <div>
          <h1>Reach your people</h1>
          <p>
            {isDraft(event)
              ? "Publish your event to activate its invitation."
              : "Share your event link and downloadable QR graphic."}
          </p>
        </div>
      </header>
      <EventSharePanel
        event={{
          name: event.name || "Untitled event",
          slug: event.slug || null,
          registration_url: event.registration_url || null,
        }}
      />
    </>
  );
}
