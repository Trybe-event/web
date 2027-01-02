"use client";

import { FileText } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Alert, Button, Card } from "@/components/ui";
import { api, errorMessage, type Schemas } from "@/lib/api/client";

type Report = Schemas["EventReport"];

function when(iso: string) {
  return new Date(iso).toLocaleString("en", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// The event report: request a PDF, which is built in the background and emailed, and
// download the ones made in the last 30 days. While one is being prepared the list
// refreshes every few seconds.
export function EventReport({
  eventId,
  canRequest,
}: {
  eventId: string;
  canRequest: boolean;
}) {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [notice, setNotice] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await api.GET("/organizer/events/{eventId}/reports", {
      params: { path: { eventId } },
    });
    if (data) setReports(data.items);
  }, [eventId]);

  useEffect(() => {
    api
      .GET("/organizer/events/{eventId}/reports", {
        params: { path: { eventId } },
      })
      .then(({ data }) => data && setReports(data.items))
      .catch(() => {});
  }, [eventId]);

  // A report takes a moment to build and arrives by email. Nothing polls: the list is
  // fetched again when the organizer comes back to this tab while one is preparing.
  const preparing = reports?.some((r) => r.status === "queued") ?? false;
  useEffect(() => {
    if (!preparing) return;
    const onReturn = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [preparing, load]);

  async function request() {
    setBusy(true);
    setNotice(null);
    try {
      const { data, error } = await api.POST(
        "/organizer/events/{eventId}/reports",
        { params: { path: { eventId } } },
      );
      if (data) {
        setNotice({
          tone: "success",
          text: "Your report is being prepared. We will email it to the business owner as a PDF, and it will appear below.",
        });
        await load();
      } else setNotice({ tone: "danger", text: errorMessage(error) });
    } catch {
      setNotice({ tone: "danger", text: "Could not reach Trybe. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Event report</h2>
          <p className="mt-1 text-sm text-muted">
            {canRequest
              ? "A PDF of these figures, with an explanation of each section. It is emailed to the business owner and kept here for 30 days."
              : "PDFs of these figures, kept here for 30 days. An admin can request a new one."}
          </p>
        </div>
        {canRequest && (
          <Button
            onClick={() => void request()}
            loading={busy}
            disabled={preparing}
          >
            <FileText size={16} aria-hidden="true" />
            {preparing ? "Preparing report" : "Request event report"}
          </Button>
        )}
      </div>
      <div aria-live="polite">
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      </div>
      {reports && reports.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {reports.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <span>
                Requested {when(r.requested_at)}
                <span className="block text-xs text-muted">
                  {r.status === "ready"
                    ? `Ready. Available until ${when(r.expires_at)}.`
                    : r.status === "queued"
                      ? "Being prepared. We'll email it when it's ready."
                      : "This report could not be made. Request it again."}
                </span>
              </span>
              {r.status === "ready" && (
                <a
                  className="py-[5px] font-semibold underline underline-offset-4"
                  href={`/api/organizer/reports/${encodeURIComponent(r.id)}/pdf`}
                  download
                >
                  Download PDF
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
