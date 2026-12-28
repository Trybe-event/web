import Link from "next/link";

import { ButtonLink, Card, EmptyState } from "@/components/ui";
import { percent, shortDay } from "@/lib/event-analytics";
import {
  byCategory,
  came,
  changes,
  perPerson,
  ratio,
  returning,
  summary,
  totals,
  type Attendees,
  type EventTotals,
} from "@/lib/organizer-analytics";

import { Bars, Line, Note, Section, Stat } from "./analytics-charts";

function n(value: number) {
  return value.toLocaleString("en");
}

function eventDay(e: EventTotals) {
  return e.starts_at ? shortDay(e.starts_at.slice(0, 10)) : "No date";
}

// The organizer's analytics across all their published and ended events. Each section
// answers one question; sections with nothing to compare are left out.
export function OrganizerAnalyticsView({
  canCreate,
  events,
  attendees,
}: {
  canCreate: boolean;
  events: EventTotals[];
  attendees: Attendees;
}) {
  const t = totals(events);
  const c = changes(events, new Date());
  const categories = byCategory(events);
  const back = returning(attendees);
  const bestShare = Math.max(0, ...categories.map((c) => c.perPerson ?? 0));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
        <p className="text-sm text-muted">
          All your published and ended events. Counts only: no names or
          messages.
        </p>
      </div>

      {events.length === 0 ? (
        <EmptyState
          title="No figures yet"
          action={
            canCreate && (
              <ButtonLink href="/organizer/events/new">Create event</ButtonLink>
            )
          }
        >
          Publish an event and its registrations, check-ins and connections will
          add up here.
        </EmptyState>
      ) : (
        <>
          <Card
            className="p-4 text-base leading-relaxed sm:p-5"
            style={{ background: "var(--chart-track)" }}
          >
            {summary(events, attendees)}
          </Card>

          <section
            aria-label="Headline figures"
            className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
          >
            <Stat
              label="Events"
              info="Published and ended events"
              value={n(t.events)}
              change={c.events}
            />
            <Stat
              label="Admitted"
              info="Admitted registrations, added up across events"
              value={n(t.admitted)}
              change={c.admitted}
            />
            <Stat
              label="Showed up"
              info="Checked in over admitted, at events with check-in on"
              value={percent(t.checkinRate)}
              change={c.showedUp}
              meter={t.checkinRate ?? undefined}
            />
            <Stat
              label="Per person"
              info="Connections made per person who came (admitted, where check-in was off)"
              value={ratio(t.perPerson)}
              change={c.perPerson}
            />
          </section>

          <Section
            title="Event by event"
            question="How each event did, in date order"
          >
            {events.length > 1 && (
              <Line
                unit="admitted"
                points={events.map((e) => ({
                  label: eventDay(e),
                  value: e.admitted,
                }))}
                height={160}
              />
            )}
            <ul className="divide-y divide-line">
              {events.map((e) => {
                const ratePerPerson = perPerson(e.connections, came(e));
                return (
                  <li
                    key={e.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/organizer/events/${encodeURIComponent(e.id)}/analytics`}
                        className="font-semibold break-words"
                      >
                        {e.name || "Untitled event"}
                      </Link>
                      <p className="text-xs text-muted">
                        {eventDay(e)} ·{" "}
                        {e.status === "ended" ? "Ended" : "Published"}
                        {e.category ? ` · ${e.category}` : ""}
                      </p>
                    </div>
                    <dl className="grid shrink-0 grid-cols-3 gap-4 text-sm sm:text-right">
                      <div>
                        <dt className="text-xs text-muted">Admitted</dt>
                        <dd className="font-semibold tabular-nums">
                          {n(e.admitted)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">Showed up</dt>
                        <dd className="font-semibold tabular-nums">
                          {e.checkin_enabled
                            ? percent(
                                e.admitted ? e.checked_in / e.admitted : null,
                              )
                            : "Off"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">Per person</dt>
                        <dd className="font-semibold tabular-nums">
                          {ratio(ratePerPerson)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-muted">
              Showed up: admitted people checked in at least once. Per person:
              connections made at the event for each person who came.
            </p>
          </Section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section
              title="Returning attendees"
              question="Do people come back to your events?"
            >
              {attendees.unique ? (
                <>
                  <Bars
                    rows={[
                      ["One event", attendees.one_event],
                      ["Two events", attendees.two_events],
                      ["Three or more", attendees.three_plus_events],
                    ].map(([label, value]) => ({
                      label: label as string,
                      figure: `${n(value as number)} ${value === 1 ? "person" : "people"}`,
                      share: ((value as number) / attendees.unique) * 100,
                    }))}
                  />
                  <p className="text-xs text-muted">
                    {n(attendees.unique)} unique people admitted to your events,
                    by how many of them each person was admitted to.
                  </p>
                  {back === 0 && events.length > 1 && (
                    <Note>
                      Nobody has come to a second event yet. An update to past
                      attendees when you publish the next one can help.
                    </Note>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted">
                  Nobody has been admitted to your events yet.
                </p>
              )}
            </Section>

            {categories.length > 1 && (
              <Section
                title="Best categories"
                question="Which kinds of event lead to the most connections?"
              >
                <Bars
                  rows={categories.map((c) => ({
                    label: c.category,
                    figure: `${ratio(c.perPerson)} per person`,
                    hint: `${n(c.events)} ${c.events === 1 ? "event" : "events"}, ${n(c.admitted)} admitted`,
                    share: bestShare
                      ? ((c.perPerson ?? 0) / bestShare) * 100
                      : 0,
                  }))}
                />
                <p className="text-xs text-muted">
                  Ranked by connections made for each person who came, then by
                  people admitted.
                </p>
              </Section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
