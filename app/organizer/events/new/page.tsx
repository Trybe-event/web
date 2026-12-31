import { EventBasics, EventDetails } from "@/components/organizer/event-fields";
import { EventForm } from "@/components/organizer/event-form";
import { EventSettings } from "@/components/organizer/event-settings";
import { WorkspaceShell } from "@/components/auth/workspace";
import { loadPlatform } from "@/lib/platform";
import { requireAccount, requireRole } from "@/lib/session";
export default async function NewEventPage() {
  const access = await requireAccount("organizer");
  if ("unavailable" in access) return null;
  requireRole(access.account, "admin");
  const { categories } = await loadPlatform();
  return (
    <WorkspaceShell type="organizer" organizerAccount={access.account}>
      <h1 className="mt-8 text-3xl font-bold">Create your event.</h1>
      <EventForm
        organizerId={access.account.id}
        basics={<EventBasics />}
        details={<EventDetails categories={categories} />}
        settings={<EventSettings reviewOnly />}
      />
    </WorkspaceShell>
  );
}
