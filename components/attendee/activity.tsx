import Link from "next/link";

import { Stat } from "@/components/organizer/analytics-charts";
import { ButtonLink, Card, EmptyState } from "@/components/ui";
import {
  STATE_LABELS,
  eventFacts,
  eventState,
  summary,
  type ActivityEvent,
  type Totals,
} from "@/lib/attendee-activity";

type Item = ActivityEvent & { id: string; name: string; slug: string | null };

function n(value: number) {
  return value.toLocaleString("en");
}

function day(iso: string | null) {
  if (!iso) return "Date to be announced";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// The attendee's own activity: totals across their events and a timeline of each one,
// newest first. Only their own figures; it names nobody else.
export function AttendeeActivity({
  events,
  totals,
  now,
}: {
  events: Item[];
  totals: Totals;
  now: Date;
}) {
  const checkedIn = events.filter((e) => e.checked_in).length;
  return (
    <div className="space-y-4">
      <header className="attendee-page-heading">
        <span className="attendee-kicker">WHAT YOUR EVENTS LED TO</span>
        <h1>Activity</h1>
        <p>Only you can see this page.</p>
      </header>

      {events.length === 0 ? (
        <EmptyState
          title="Your timeline starts with your first event"
          action={
            <ButtonLink href="/attendee/discover">Discover events</ButtonLink>
          }
        >
          Join an event and the people you meet there will add up here.
        </EmptyState>
      ) : (
        <>
          <Card
            className="p-4 text-base leading-relaxed sm:p-5"
            style={{ background: "var(--chart-track)" }}
          >
            {summary(events, totals)}
          </Card>

          <section
            aria-label="Your totals"
            className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
          >
            <Stat
              label="Events"
              value={n(events.length)}
              caption={`Joined. Checked in at ${n(checkedIn)}`}
            />
            <Stat
              label="Connections"
              value={n(totals.connections)}
              caption="People you're connected with now"
            />
            <Stat
              label="Conversations"
              value={n(totals.conversations)}
              caption="With at least one message"
            />
            <Stat
              label="Messages sent"
              value={n(totals.messages_sent)}
              caption="By you, to your connections"
            />
          </section>

          <Card className="space-y-4 p-4 sm:p-5">
            <div>
              <h2 className="text-base font-semibold">Timeline</h2>
              <p className="text-sm text-muted">
                Each event you joined, newest first, and what came of it.
              </p>
            </div>
            <ol className="relative space-y-5 border-l border-line pl-5">
              {events.map((e) => {
                const state = eventState(e, now);
                const facts = eventFacts(e);
                const base = e.slug
                  ? `/events/${encodeURIComponent(e.slug)}`
                  : undefined;
                const open = base && state !== "left";
                return (
                  <li key={e.id} className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[27px] top-1.5 size-3 rounded-full border-2"
                      style={{
                        background:
                          state === "checked_in"
                            ? "var(--chart-bar)"
                            : "var(--surface)",
                        borderColor: "var(--chart-bar)",
                      }}
                    />
                    <p className="text-xs text-muted">
                      {day(e.starts_at)} · {STATE_LABELS[state]}
                    </p>
                    {open ? (
                      <Link href={base} className="font-semibold break-words">
                        {e.name || "Untitled event"}
                      </Link>
                    ) : (
                      <p className="font-semibold break-words">
                        {e.name || "Untitled event"}
                      </p>
                    )}
                    <p className="text-sm">
                      {facts.length
                        ? facts.join(" · ")
                        : state === "upcoming"
                          ? "Save sessions to your agenda and see who else is going."
                          : "No connections from this event."}
                    </p>
                    {open && (e.saved_sessions > 0 || e.connections > 0) && (
                      <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
                        {e.saved_sessions > 0 && (
                          <Link href={`${base}/agenda`}>Your agenda</Link>
                        )}
                        {e.connections > 0 && (
                          <Link href={`${base}/connections`}>
                            People you met
                          </Link>
                        )}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
            <p className="text-xs text-muted">
              Checked in: scanned in on at least one day. Events without
              check-in show as joined. Met: people you&apos;re connected with
              who you connected with at that event.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
