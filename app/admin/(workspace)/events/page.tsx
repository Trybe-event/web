import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";

import { Day } from "@/components/admin/history";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  Input,
  Select,
} from "@/components/ui";
import { eventQuery, loadAdminEvents } from "@/lib/admin";

export const metadata: Metadata = { title: "Events" };

export default async function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = eventQuery(await searchParams);
  const page = await loadAdminEvents(query);
  const { cursor, ...filters } = query;
  const filtered = Object.keys(filters).length > 0;
  return (
    <section className="space-y-4 py-6" aria-labelledby="events-heading">
      <h1 id="events-heading" className="font-display text-3xl font-bold">
        Events
      </h1>
      <Form
        action="/admin/events"
        role="search"
        className="flex flex-wrap items-center gap-2"
      >
        <Input
          type="search"
          name="q"
          aria-label="Event or organization"
          placeholder="Event or organization"
          maxLength={100}
          defaultValue={query.q}
          className="sm:w-64"
        />
        <Select
          name="status"
          aria-label="Status"
          defaultValue={query.status ?? ""}
          className="flex-1 sm:w-40 sm:flex-none"
        >
          <option value="">Any status</option>
          <option value="published">Published</option>
          <option value="ended">Ended</option>
          <option value="taken_down">Taken down</option>
        </Select>
        <Button type="submit">Search</Button>
      </Form>

      {!page ? (
        <Alert>Events could not be loaded. Try again.</Alert>
      ) : page.items.length === 0 ? (
        <EmptyState
          title={filtered ? "No events match" : "No published events"}
          action={
            filtered && (
              <ButtonLink href="/admin/events" variant="secondary">
                Show all events
              </ButtonLink>
            )
          }
        >
          {filtered
            ? "Try part of a name, or change the status."
            : "Events show up here once an organizer publishes them."}
        </EmptyState>
      ) : (
        <ul className="border-t border-line">
          {page.items.map((event) => (
            <li key={event.id} className="border-b border-line">
              <Link
                href={`/admin/events/${event.id}`}
                className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-line/30"
              >
                <span className="min-w-0 flex-1 basis-full break-words sm:basis-40">
                  <span className="font-semibold">{event.name}</span>
                  <span className="block text-sm text-muted">
                    {event.organization} · <Day at={event.starts_at} /> ·{" "}
                    {event.registrations.toLocaleString("en")} registered
                  </span>
                </span>
                {event.open_reports > 0 && (
                  <Badge>
                    {event.open_reports} open{" "}
                    {event.open_reports === 1 ? "report" : "reports"}
                  </Badge>
                )}
                {event.featured && <Badge tone="success">Featured</Badge>}
                {event.status === "ended" && <Badge>Ended</Badge>}
                {event.status === "taken_down" && (
                  <Badge tone="danger">Taken down</Badge>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <nav aria-label="Event pages" className="flex flex-wrap gap-3">
        {cursor && (
          <ButtonLink
            href={{ pathname: "/admin/events", query: filters }}
            variant="secondary"
          >
            Newest
          </ButtonLink>
        )}
        {page?.next_cursor && (
          <ButtonLink
            href={{
              pathname: "/admin/events",
              query: { ...filters, cursor: page.next_cursor },
            }}
            variant="secondary"
          >
            Next page
          </ButtonLink>
        )}
      </nav>
    </section>
  );
}
