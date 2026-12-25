import type { Metadata } from "next";
import Link from "next/link";

import { DecisionsCard, ReportsCard } from "@/components/admin/history";
import { Alert, Badge, ButtonLink, Card } from "@/components/ui";
import { loadAdminEvent } from "@/lib/admin";
import { routes } from "@/lib/routes";
import { EventActions } from "./event-actions";

export const metadata: Metadata = { title: "Event" };

export default async function AdminEventPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const detail = await loadAdminEvent((await params).eventId);
  if (!detail)
    return (
      <Alert>
        This event could not be loaded.{" "}
        <ButtonLink href="/admin/events">Back to events</ButtonLink>
      </Alert>
    );
  const { event, reports, actions } = detail;
  const when = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: event.timezone,
  });
  const over = new Date(event.ends_at) <= new Date();
  const venue = [detail.venue_name, detail.venue_address]
    .filter(Boolean)
    .join(", ");
  return (
    <section className="space-y-4 py-6" aria-labelledby="event-heading">
      <ButtonLink href="/admin/events" variant="secondary">
        Back to events
      </ButtonLink>
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1
            id="event-heading"
            className="break-words font-display text-3xl font-bold"
          >
            {event.name}
          </h1>
          <p className="text-muted">
            <Link
              className="underline"
              href={`/admin/users/${event.organizer_id}`}
            >
              {event.organization}
            </Link>{" "}
            · {event.registrations.toLocaleString("en")} registered
          </p>
        </div>
        {event.visibility === "private" && <Badge>Private</Badge>}
        {event.featured && <Badge tone="success">Featured</Badge>}
        <Badge tone={event.status === "taken_down" ? "danger" : "neutral"}>
          {event.status === "taken_down"
            ? "Taken down"
            : event.status === "ended"
              ? "Ended"
              : "Published"}
        </Badge>
        <EventActions
          event={event}
          canFeature={
            event.status === "published" &&
            event.visibility === "public" &&
            !over
          }
        />
      </header>

      <Card className="space-y-3" aria-labelledby="event-content">
        <h2 id="event-content" className="text-lg font-bold">
          What people see
        </h2>
        {detail.image_url && (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img
            src={detail.image_url}
            alt="Event cover"
            className="max-h-64 max-w-full rounded-lg"
          />
        )}
        <dl className="space-y-2 break-words text-sm">
          <div>
            <dt className="text-muted">When</dt>
            <dd>
              {when.format(new Date(event.starts_at))} to{" "}
              {when.format(new Date(event.ends_at))} ({event.timezone})
            </dd>
          </div>
          {venue && (
            <div>
              <dt className="text-muted">Venue</dt>
              <dd>{venue}</dd>
            </div>
          )}
          {detail.attendance_url && (
            <div>
              <dt className="text-muted">Online link</dt>
              {/* Text, not a link: it may be the reason the event was reported. */}
              <dd className="break-all">{detail.attendance_url}</dd>
            </div>
          )}
          {detail.summary && (
            <div>
              <dt className="text-muted">Summary</dt>
              <dd>{detail.summary}</dd>
            </div>
          )}
          {detail.description && (
            <div>
              <dt className="text-muted">Description</dt>
              <dd className="whitespace-pre-wrap">{detail.description}</dd>
            </div>
          )}
        </dl>
        {event.status !== "taken_down" && (
          <ButtonLink
            href={routes.eventLanding(event.slug)}
            variant="secondary"
          >
            Open event page
          </ButtonLink>
        )}
      </Card>

      <ReportsCard title="Reports made at this event" reports={reports} />
      <DecisionsCard actions={actions} />
    </section>
  );
}
