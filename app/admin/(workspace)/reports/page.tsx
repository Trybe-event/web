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
  Select,
} from "@/components/ui";
import { loadReports, reportQuery } from "@/lib/admin";
import { STATUS_LABELS, TARGET_LABELS } from "@/lib/admin-reports";
import { REPORT_REASONS } from "@/lib/reports";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = reportQuery(await searchParams);
  const result = await loadReports(query);
  const filters = {
    status: query.status ?? "all",
    ...(query.type && { type: query.type }),
  };
  const waiting = query.status === "open";
  const unfiltered = !query.status && !query.type && !query.cursor;
  return (
    <section className="space-y-4 py-6" aria-labelledby="reports-heading">
      <h1 id="reports-heading" className="font-display text-3xl font-bold">
        Reports
      </h1>
      <Form action="/admin/reports" className="flex flex-wrap gap-2">
        <Select
          name="status"
          aria-label="Status"
          defaultValue={filters.status}
          className="min-w-32 flex-1 sm:w-40 sm:flex-none"
        >
          <option value="open">Open</option>
          <option value="actioned">Acted on</option>
          <option value="dismissed">Dismissed</option>
          <option value="all">Any status</option>
        </Select>
        <Select
          name="type"
          aria-label="What was reported"
          defaultValue={query.type ?? ""}
          className="min-w-32 flex-1 sm:w-40 sm:flex-none"
        >
          <option value="">Everything</option>
          <option value="profile">People</option>
          <option value="message">Messages</option>
          <option value="event">Events</option>
        </Select>
        <Button type="submit">Show</Button>
      </Form>

      {result.kind === "unavailable" ? (
        <Alert>
          Reports could not be loaded.{" "}
          <ButtonLink href="/admin/reports">Try again</ButtonLink>
        </Alert>
      ) : result.queue.items.length === 0 ? (
        <EmptyState
          title={
            waiting
              ? "Nothing waiting for a decision"
              : unfiltered
                ? "No reports yet"
                : "No reports match"
          }
          action={
            filters.status !== "all" && (
              <ButtonLink href="/admin/reports?status=all" variant="secondary">
                Show all reports
              </ButtonLink>
            )
          }
        >
          {waiting || unfiltered
            ? "New reports from attendees show up here."
            : "Try another status or type."}
        </EmptyState>
      ) : (
        <ul className="border-t border-line">
          {result.queue.items.map((report) => (
            <li key={report.id} className="border-b border-line">
              <Link
                href={`/admin/reports/${report.id}`}
                className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-line/30"
              >
                <span className="min-w-0 flex-1 basis-40 break-words">
                  <span className="font-semibold">
                    {REPORT_REASONS[report.reason]}
                  </span>
                  <span className="block text-sm text-muted">
                    {TARGET_LABELS[report.target_type]}:{" "}
                    {report.target_type === "event"
                      ? report.event_name || "Deleted event"
                      : report.account_name}{" "}
                    · <Day at={report.created_at} />
                  </span>
                </span>
                <Badge>{STATUS_LABELS[report.status]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <nav aria-label="Report pages" className="flex flex-wrap gap-3">
        {query.cursor && (
          <ButtonLink
            href={{ pathname: "/admin/reports", query: filters }}
            variant="secondary"
          >
            Newest
          </ButtonLink>
        )}
        {result.kind === "loaded" && result.queue.next_cursor && (
          <ButtonLink
            href={{
              pathname: "/admin/reports",
              query: { ...filters, cursor: result.queue.next_cursor },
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
