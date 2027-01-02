import Link from "next/link";

import { Stat } from "@/components/organizer/analytics-charts";
import { ButtonLink, Card, EmptyState } from "@/components/ui";
import {
  STATE_LABELS,
  eventFacts,
  eventState,
  tiles,
  type ActivityEvent,
  type Totals,
} from "@/lib/attendee-activity";

type Item = ActivityEvent & {
  id: string;
  name: string;
  slug: string | null;
  joined_at: string;
};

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
  totals: Totals & {
    last_30_days: { connections: number; conversations: number };
  };
  now: Date;
}) {
  const t = tiles(events, totals, now);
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
          <section
            aria-label="Your totals"
            className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
          >
            <Stat
              label="Events"
              info="Events you joined"
              value={n(events.length)}
              change={t.events}
            />
            <Stat
              label="Checked in"
              info="Events you were scanned in at, on at least one day"
              value={n(t.checkedIn.value)}
              of={n(events.length)}
              change={t.checkedIn.change}
              meter={t.checkedIn.value / events.length}
            />
            <Stat
              label="Connections"
              info="People you're connected with now"
              value={n(totals.connections)}
              change={t.connections}
            />
            <Stat
              label="Conversations"
              info="Conversations with at least one message"
              value={n(totals.conversations)}
              change={t.conversations}
            />
          </section>

          <Card className="space-y-4 p-4 sm:p-5">
            <div>
              <h2 className="text-base font-semibold">Timeline</h2>
              <p className="text-sm text-muted">Newest first</p>
            </div>
            {/* The line is the list's 1px left border, 20px left of each item; each dot
                is centred on it at left -20.5px. */}
            <ol className="relative space-y-5 border-l border-line pl-[20px]">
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
                      className="absolute left-[-20.5px] top-[5px] size-3 -translate-x-1/2 rounded-full border-2"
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
                      <p className="flex flex-wrap gap-x-4 text-sm *:py-[5px]">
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
          </Card>
        </>
      )}
    </div>
  );
}
