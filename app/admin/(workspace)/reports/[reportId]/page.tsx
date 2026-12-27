import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Day, DecisionsCard } from "@/components/admin/history";
import { Alert, Badge, ButtonLink, Card } from "@/components/ui";
import { loadReport } from "@/lib/admin";
import { STATUS_LABELS, TARGET_LABELS } from "@/lib/admin-reports";
import { REPORT_REASONS } from "@/lib/reports";
import { ReportActions } from "./report-actions";

export const metadata: Metadata = { title: "Report" };

export default async function ReportPage({
  params,
}: {
  params: Promise<{ reportId: string }>;
}) {
  const result = await loadReport((await params).reportId);
  if (result.kind === "not_found") notFound();
  if (result.kind === "unavailable")
    return (
      <Alert>
        This report could not be loaded.{" "}
        <ButtonLink href="/admin/reports">Back to reports</ButtonLink>
      </Alert>
    );
  const { report, message, actions } = result.detail;
  return (
    <section className="space-y-4 py-6" aria-labelledby="report-heading">
      <ButtonLink href="/admin/reports" variant="secondary">
        Back to reports
      </ButtonLink>
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1
            id="report-heading"
            className="break-words font-display text-3xl font-bold"
          >
            {REPORT_REASONS[report.reason]}
          </h1>
          <p className="text-muted">
            Reported <Day at={report.created_at} />
          </p>
        </div>
        <Badge>{STATUS_LABELS[report.status]}</Badge>
      </header>

      <Card>
        <dl className="space-y-3 break-words">
          {report.account_id && (
            <div>
              <dt className="text-sm text-muted">
                {report.target_type === "profile"
                  ? "Person"
                  : `${TARGET_LABELS[report.target_type]} from`}
              </dt>
              <dd>
                <Link
                  className="font-semibold underline"
                  href={`/admin/users/${report.account_id}`}
                >
                  {report.account_name}
                </Link>
              </dd>
            </div>
          )}
          {message && (
            <div>
              <dt className="text-sm text-muted">Reported message</dt>
              <dd className="mt-1 whitespace-pre-wrap rounded-lg border border-line p-3">
                {message}
              </dd>
            </div>
          )}
          {report.event_id && (
            <div>
              <dt className="text-sm text-muted">
                {report.target_type === "event" ? "Event" : "Where they met"}
              </dt>
              <dd>
                <Link
                  className="font-semibold underline"
                  href={`/admin/events/${report.event_id}`}
                >
                  {report.event_name}
                </Link>
              </dd>
            </div>
          )}
          <div>
            <dt className="text-sm text-muted">What the reporter wrote</dt>
            <dd className="whitespace-pre-wrap">
              {report.details || "Nothing more."}
            </dd>
          </div>
        </dl>
      </Card>
      <ReportActions
        reportId={report.id}
        reportStatus={report.status}
        targetType={report.target_type}
      />
      <DecisionsCard actions={actions} />
    </section>
  );
}
