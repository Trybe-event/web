import type { Metadata } from "next";
import { Alert } from "@/components/ui";
import { RetryDashboard } from "@/components/organizer/retry-dashboard";
import { loadOwnedEvent } from "@/lib/organizer-event";
import { loadEventAnalytics } from "@/lib/organizer-dashboard";
import { EventAnalyticsView } from "@/components/organizer/event-analytics";
import { EventReport } from "@/components/organizer/event-report";
import { hasRole } from "@/lib/team";
export const metadata: Metadata = { title: "Event analytics" };

const RANGES = new Set(["7d", "30d", "all"]);

export default async function EventAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const owned = await loadOwnedEvent(id);
  if (!owned) return null;
  const raw = (await searchParams)?.range;
  const range = typeof raw === "string" && RANGES.has(raw) ? raw : "all";
  const analytics = await loadEventAnalytics(id, range);
  if (!analytics)
    return (
      <Alert>
        Analytics could not be loaded. <RetryDashboard />
      </Alert>
    );
  return (
    <div className="space-y-6">
      <EventAnalyticsView
        analytics={analytics}
        eventName={owned.event.name || "event"}
        timezone={owned.event.timezone || "UTC"}
        capacity={owned.event.capacity}
        basePath={`/organizer/events/${encodeURIComponent(id)}/analytics`}
        report={
          owned.event.status !== "draft" ? (
            <EventReport
              eventId={id}
              canRequest={hasRole(owned.account, "admin")}
            />
          ) : undefined
        }
      />
      <p className="text-xs text-muted">
        Page views, ticket sales and earnings appear here once paid tickets and
        event page tracking are available.
      </p>
    </div>
  );
}
