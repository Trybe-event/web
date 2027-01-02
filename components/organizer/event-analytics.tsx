"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button, Card, Select } from "@/components/ui";
import { SESSION_KIND_LABELS, type SessionKind } from "@/lib/agenda";
import {
  analyticsCsv,
  busiestHour,
  clockLabel,
  eventChanges,
  hoursFor,
  journey,
  percent,
  runningTotal,
  shortDay,
  summary,
  todayIn,
} from "@/lib/event-analytics";
import type { EventAnalytics } from "@/lib/organizer-dashboard";

import {
  Bars,
  Line,
  Note,
  Section,
  Stat,
  StatusSplit,
} from "./analytics-charts";

const RANGES = [
  ["7d", "7 days"],
  ["30d", "30 days"],
  ["all", "All time"],
] as const;

const STATUSES = [
  ["active", "Admitted", "var(--status-admitted)"],
  ["pending", "Waiting for review", "var(--status-pending)"],
  ["waitlisted", "Waitlisted", "var(--status-waitlisted)"],
  ["rejected", "Rejected", "var(--status-rejected)"],
  ["left", "Left or removed", "var(--status-left)"],
] as const;

function n(value: number) {
  return value.toLocaleString("en");
}

// The organizer's analytics for one event. Every section answers one question, and a
// section only appears when it applies to this event: check-in, a program, a capacity
// and registration questions are all optional, so a gala, a hackathon, an online talk
// and a conference each get a page that fits them.
export function EventAnalyticsView({
  analytics: a,
  eventName,
  timezone,
  capacity,
  basePath,
  report,
}: {
  analytics: EventAnalytics;
  eventName: string;
  timezone: string;
  capacity?: number | null;
  basePath: string;
  report?: React.ReactNode;
}) {
  const days = a.checkin.days.map((d) => d.day);
  const [day, setDay] = useState(days.at(-1) ?? "");
  const admitted = a.registrations.by_status.active ?? 0;
  const left =
    (a.registrations.by_status.left ?? 0) +
    (a.registrations.by_status.removed ?? 0);
  const growth = runningTotal(
    a.registrations.by_day,
    a.registrations.total,
    a.range,
    todayIn(timezone),
  );
  const path = journey(a.funnel, a.checkin.enabled);
  const period =
    a.range === "7d"
      ? "the last 7 days"
      : a.range === "30d"
        ? "the last 30 days"
        : "";
  const cameOrAdmitted =
    a.checkin.enabled && a.checkin.checked_in > 0
      ? a.checkin.checked_in
      : admitted;
  const change = eventChanges({
    range: a.range,
    activity: a.activity,
    previous: a.previous,
    byDay: a.registrations.by_day,
    today: todayIn(timezone),
    registered: a.registrations.total,
    admitted,
    capacity,
    checkedIn: a.checkin.checked_in,
    notCheckedIn: a.checkin.not_checked_in,
    questionsAsked: a.engagement.questions_asked,
    questionsAnswered: a.engagement.questions_answered,
    connections: a.networking.connections,
    people: cameOrAdmitted,
  });

  function download() {
    const blob = new Blob([analyticsCsv(a, eventName)], {
      type: "text/csv;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `analytics-${eventName.replace(/[^\w-]+/g, "-").toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
          <p className="text-sm text-muted">
            Live figures for this event. Counts only: no names or messages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="Period"
            className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-sm"
          >
            {RANGES.map(([key, label]) => (
              <Link
                key={key}
                href={`${basePath}?range=${key}`}
                scroll={false}
                aria-current={a.range === key ? "page" : undefined}
                className={`rounded-md px-3 py-1.5 ${a.range === key ? "bg-paper font-semibold" : "text-muted hover:text-ink"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <Button variant="secondary" size="sm" onClick={download}>
            <Download size={15} aria-hidden="true" /> Export
          </Button>
        </div>
      </div>

      <Card
        className="p-4 text-base leading-relaxed sm:p-5"
        style={{ background: "var(--chart-track)" }}
      >
        {summary(a, eventName, capacity)}
      </Card>

      <section
        aria-label="Headline figures"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        <Stat
          label="Registered"
          info="Everyone who registered, whatever their status"
          value={n(a.registrations.total)}
          change={change.registered}
        />
        {capacity ? (
          <Stat
            label="Places filled"
            info="Places taken by admitted people"
            value={n(admitted)}
            of={n(capacity)}
            change={change.admitted}
            meter={admitted / capacity}
          />
        ) : (
          <Stat
            label="Admitted"
            info="Registered and let in (no capacity set)"
            value={n(admitted)}
            change={change.admitted}
          />
        )}
        {a.checkin.enabled ? (
          <Stat
            label="Showed up"
            info="Admitted people checked in at least once"
            value={percent(a.checkin.rate)}
            change={change.showedUp}
            meter={a.checkin.rate ?? undefined}
          />
        ) : (
          <Stat
            label="Questions answered"
            info="Questions from attendees you answered"
            value={n(a.engagement.questions_answered)}
            of={n(a.engagement.questions_asked)}
            change={change.questions}
          />
        )}
        <Stat
          label="Connections made"
          info={`Connections made at this event. Per person: over people ${a.checkin.enabled && a.checkin.checked_in > 0 ? "who came" : "admitted"}`}
          value={n(a.networking.connections)}
          change={change.connections}
        />
      </section>

      <Section
        title="How registrations built up"
        question={`Total registered by the end of each day${capacity ? `, against your ${n(capacity)} places` : ""}${period ? ` (${period})` : ""}`}
      >
        {a.registrations.total ? (
          <Line
            unit="registered"
            points={growth.map((g) => ({
              label: shortDay(g.day),
              value: g.total,
            }))}
            reference={
              capacity
                ? { value: capacity, label: `${n(capacity)} places` }
                : undefined
            }
            highlight={{
              index: growth.length - 1,
              text: `${n(growth.at(-1)?.total ?? 0)} registered`,
            }}
          />
        ) : (
          <p className="text-sm text-muted">
            Nobody has registered yet. Share your event link to get started.
          </p>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="Attendee journey"
          question="Of everyone who registered, how many reached each step"
        >
          <Bars
            rows={path.rows.map((r, i) => ({
              label: r.label,
              figure: n(r.value),
              share: r.share,
              hint: i ? `${r.share}%` : undefined,
            }))}
          />
          {path.loss && (
            <Note>
              {path.loss.label === "Admitted" &&
                `${n(path.loss.lost)} registered ${path.loss.lost === 1 ? "person is" : "people are"} not admitted yet: waiting for review, waitlisted, rejected or left.`}
              {path.loss.label === "Checked in" &&
                `Biggest loss: ${n(path.loss.lost)} admitted ${path.loss.lost === 1 ? "person" : "people"} never checked in.`}
              {path.loss.label === "Made a connection" &&
                `Biggest loss: ${n(path.loss.lost)} ${path.loss.lost === 1 ? "person has" : "people have"} not connected with anyone yet. An announcement inviting people to say hello can help.`}
            </Note>
          )}
        </Section>
        <Section
          title="Who is in"
          question="Every registration, by where it stands now"
        >
          <StatusSplit
            parts={STATUSES.map(([key, label, color]) => ({
              label,
              color,
              value:
                key === "left" ? left : (a.registrations.by_status[key] ?? 0),
            })).filter((p) => p.value > 0 || p.label === "Admitted")}
          />
        </Section>
      </div>

      {a.checkin.enabled && (
        <ArrivalsSection
          a={a}
          day={day}
          days={days}
          setDay={setDay}
          timezone={timezone}
        />
      )}

      {a.sessions.length > 0 && (
        <Section
          title="Sessions people saved"
          question="Share of admitted attendees who added each session to My agenda"
        >
          <Bars
            rows={[...a.sessions]
              .sort((x, y) => y.bookmarks - x.bookmarks)
              .map((s) => {
                const share = admitted
                  ? Math.round((s.bookmarks / admitted) * 100)
                  : 0;
                return {
                  label: s.title,
                  hint: s.kind
                    ? (SESSION_KIND_LABELS[s.kind as SessionKind] ?? s.kind)
                    : undefined,
                  figure: `${share}% · ${n(s.bookmarks)}`,
                  share,
                };
              })}
          />
        </Section>
      )}

      {a.questions.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {a.questions.map((q) => (
            <Section
              key={q.id}
              title={q.label}
              question={`${n(q.answered)} answered${q.kind === "multi" ? " (several choices allowed, so shares can add up to more than 100%)" : ""}`}
            >
              {q.choices.length ? (
                <Bars
                  rows={[...q.choices]
                    .sort((x, y) => y.people - x.people)
                    .map((c) => {
                      const share = q.answered
                        ? Math.round((c.people / q.answered) * 100)
                        : 0;
                      return {
                        label: c.choice,
                        figure: `${n(c.people)} · ${share}%`,
                        share,
                      };
                    })}
                />
              ) : (
                <p className="text-sm text-muted">
                  Written answers are counted here. Read them on the Attendance
                  page.
                </p>
              )}
            </Section>
          ))}
        </div>
      )}

      <Section
        title="Networking and Q&A"
        question="What people did together at this event, counted, never named"
      >
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {[
            ["Connection requests sent", a.networking.requests_sent],
            ["Requests accepted", a.networking.requests_accepted],
            ["Conversations started", a.networking.conversations],
            ["Questions asked", a.engagement.questions_asked],
            ["Questions answered", a.engagement.questions_answered],
            [
              "People reached by announcements",
              a.engagement.announcement_reach,
            ],
          ].map(([label, value]) => (
            <div key={label as string} className="border-b border-line pb-2">
              <dt className="break-words text-muted">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {n(value as number)}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      {report}
    </div>
  );
}

function ArrivalsSection({
  a,
  day,
  days,
  setDay,
  timezone,
}: {
  a: EventAnalytics;
  day: string;
  days: string[];
  setDay: (d: string) => void;
  timezone: string;
}) {
  const hours = hoursFor(a.checkin.arrivals, day);
  const busy = busiestHour(hours);
  const active = hours.filter((h) => h.checked_in > 0).map((h) => h.hour);
  // The hours around the arrivals, at least eight, so the line reads as a day.
  let from = active.length ? Math.max(0, Math.min(...active) - 2) : 8;
  let to = active.length ? Math.min(23, Math.max(...active) + 2) : 18;
  while (to - from < 7) {
    if (from > 0) from--;
    if (to - from < 7 && to < 23) to++;
  }
  const shown = hours.filter((h) => h.hour >= from && h.hour <= to);
  const peakIndex = busy ? shown.findIndex((h) => h.hour === busy.hour) : -1;
  return (
    <div className={`grid gap-4 ${days.length > 1 ? "lg:grid-cols-3" : ""}`}>
      <Section
        className={days.length > 1 ? "lg:col-span-2" : ""}
        title={days.length ? `Arrivals on ${shortDay(day)}` : "Arrivals"}
        question={
          busy
            ? `People checked in each hour (${timezone}). The door was busiest at ${clockLabel(busy.hour)}.`
            : `People checked in each hour (${timezone}).`
        }
      >
        <div>
          {days.length ? (
            <Line
              unit="checked in"
              height={170}
              points={shown.map((h) => ({
                label: clockLabel(h.hour),
                value: h.checked_in,
              }))}
              highlight={
                busy && peakIndex >= 0
                  ? {
                      index: peakIndex,
                      text: `${n(busy.checked_in)} at ${clockLabel(busy.hour)}`,
                    }
                  : undefined
              }
            />
          ) : (
            <p className="text-sm text-muted">
              Nobody has checked in yet. Arrivals appear here as you scan
              passes.
            </p>
          )}
        </div>
        {days.length > 1 && (
          <label className="inline-flex items-center gap-2 text-sm">
            Day
            <Select value={day} onChange={(e) => setDay(e.target.value)}>
              {days.map((d) => (
                <option key={d} value={d}>
                  {shortDay(d)}
                </option>
              ))}
            </Select>
          </label>
        )}
        <p className="text-xs text-muted">
          {n(a.checkin.by_method.scan ?? 0)} scanned ·{" "}
          {n(a.checkin.by_method.manual ?? 0)} checked in by name
        </p>
      </Section>
      {days.length > 1 && (
        <Section
          title="Checked in each day"
          question={
            a.checkin.mode === "daily"
              ? "People are checked in on every day they come"
              : "Each person is checked in once, on their first day"
          }
        >
          <Bars
            rows={a.checkin.days.map((d) => {
              const share = a.checkin.admitted
                ? Math.round((d.checked_in / a.checkin.admitted) * 100)
                : 0;
              return {
                label: shortDay(d.day),
                figure: `${n(d.checked_in)} · ${share}%`,
                share,
              };
            })}
          />
        </Section>
      )}
    </div>
  );
}
