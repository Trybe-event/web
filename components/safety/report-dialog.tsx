"use client";

import { Flag } from "lucide-react";
import { useState, type FormEvent } from "react";

import {
  Alert,
  Button,
  Dialog,
  Field,
  Select,
  Textarea,
} from "@/components/ui";
import { api, errorMessage, fieldErrors } from "@/lib/api/client";
import { REPORT_REASONS, type ReportReason } from "@/lib/reports";

export type ReportTarget = {
  type: "profile" | "message" | "event";
  id: string;
  title: string;
};

// ReportDialog sends one report to Trybe. It is open while there is a target.
export function ReportDialog({
  target,
  onClose,
}: {
  target?: ReportTarget;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  function close() {
    setReason("");
    setDetails("");
    setErrors({});
    setFailure("");
    setSent(false);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !target) return;
    if (!reason) return setErrors({ reason: "Choose a reason." });
    setErrors({});
    setFailure("");
    setPending(true);
    const result = await api
      .POST("/reports", {
        body: {
          target_type: target.type,
          target_id: target.id,
          reason: reason as ReportReason,
          details: details.trim() || undefined,
        },
      })
      .catch(() => undefined);
    setPending(false);
    if (result?.response.ok) return setSent(true);
    setErrors(fieldErrors(result?.error));
    setFailure(
      errorMessage(result?.error, "The report wasn't sent. Try again."),
    );
  }

  return (
    <Dialog
      open={Boolean(target)}
      onClose={close}
      title={target?.title ?? "Report"}
      description={
        target?.type === "message"
          ? "Trybe sees this message, not the rest of your chat. The sender isn't told."
          : target?.type === "event"
            ? "Reports go to Trybe. The organizer isn't told."
            : "Reports go to Trybe. This person isn't told."
      }
      actions={
        sent ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" disabled={pending} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" form="report-form" loading={pending}>
              Send report
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <Alert tone="success">Report received. Trybe will review it.</Alert>
      ) : (
        <form id="report-form" onSubmit={submit} className="space-y-4">
          {failure && <Alert>{failure}</Alert>}
          <Field label="Reason" error={errors.reason}>
            {(control) => (
              <Select
                {...control}
                value={reason}
                disabled={pending}
                onChange={(event) => setReason(event.target.value)}
              >
                <option value="">Choose a reason</option>
                {Object.entries(REPORT_REASONS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Details" optional error={errors.details}>
            {(control) => (
              <Textarea
                {...control}
                value={details}
                maxLength={1000}
                disabled={pending}
                onChange={(event) => setDetails(event.target.value)}
              />
            )}
          </Field>
        </form>
      )}
    </Dialog>
  );
}

// ReportButton opens the dialog for a person or an event.
export function ReportButton({
  target,
  label,
}: {
  target: ReportTarget;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <Flag size={14} aria-hidden="true" /> {label}
      </Button>
      <ReportDialog
        target={open ? target : undefined}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
