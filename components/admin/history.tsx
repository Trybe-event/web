import Link from "next/link";

import { Badge, Card } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import {
  DECISION_LABELS,
  STATUS_LABELS,
  TARGET_LABELS,
} from "@/lib/admin-reports";
import { REPORT_REASONS } from "@/lib/reports";

export function Day({ at }: { at: string }) {
  return (
    <time dateTime={at}>
      {new Date(at).toLocaleDateString("en-GB", {
        dateStyle: "medium",
        timeZone: "UTC",
      })}
    </time>
  );
}

export function ReportsCard({
  title,
  reports,
}: {
  title: string;
  reports: Schemas["Report"][];
}) {
  return (
    <Card aria-labelledby="history-reports">
      <h2 id="history-reports" className="text-lg font-bold">
        {title}
      </h2>
      {reports.length === 0 ? (
        <p className="mt-2 text-sm text-muted">None.</p>
      ) : (
        <ul className="mt-2">
          {reports.map((report) => (
            <li key={report.id} className="border-t border-line">
              <Link
                href={`/admin/reports/${report.id}`}
                className="flex min-h-11 flex-wrap items-center gap-3 py-2 text-sm"
              >
                <span className="flex-1">
                  <span className="font-semibold">
                    {REPORT_REASONS[report.reason]}
                  </span>{" "}
                  <span className="text-muted">
                    · {TARGET_LABELS[report.target_type]}
                  </span>
                </span>
                <span className="text-muted">
                  <Day at={report.created_at} />
                </span>
                <Badge>{STATUS_LABELS[report.status]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function DecisionsCard({
  actions,
}: {
  actions: {
    action: keyof typeof DECISION_LABELS;
    reason: string;
    admin_name: string;
    created_at: string;
  }[];
}) {
  return (
    <Card aria-labelledby="history-decisions">
      <h2 id="history-decisions" className="text-lg font-bold">
        Decisions
      </h2>
      {actions.length === 0 ? (
        <p className="mt-2 text-sm text-muted">None yet.</p>
      ) : (
        <ol className="mt-2">
          {actions.map((action) => (
            <li
              key={action.created_at + action.action}
              className="border-t border-line py-3 text-sm"
            >
              <p className="font-semibold">{DECISION_LABELS[action.action]}</p>
              <p className="whitespace-pre-wrap break-words">{action.reason}</p>
              <p className="text-xs text-muted">
                <Day at={action.created_at} /> · {action.admin_name}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
