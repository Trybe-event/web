"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Alert, Button, Dialog, Field, Textarea } from "@/components/ui";
import { api, errorMessage, fieldErrors, type Schemas } from "@/lib/api/client";

const CONSEQUENCE = {
  suspend: {
    attendee: "They lose access now and leave every event they joined.",
    organizer:
      "They lose access now. Their events stay up, and attendees can still use them.",
  },
  restore: {
    attendee:
      "They get access back. Past events count as attended again, and they can join upcoming ones again.",
    organizer: "They get access to their account and events back.",
  },
};

// AccountAction suspends an active account or restores a suspended one, after a reason and
// a confirmation. Sending twice is safe: the API refuses the second.
export function AccountAction({ user }: { user: Schemas["AdminUser"] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState(false);
  const action = user.status === "suspended" ? "restore" : "suspend";
  const label = action === "suspend" ? "Suspend" : "Restore";

  function close() {
    setOpen(false);
    setReason("");
    setError("");
    setFailure("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (!reason.trim()) return setError("Explain the reason.");
    setError("");
    setFailure("");
    setPending(true);
    const result = await api
      .POST("/admin/users/{accountId}/actions", {
        params: { path: { accountId: user.id } },
        body: { action, reason: reason.trim() },
      })
      .catch(() => undefined);
    setPending(false);
    if (result?.response.ok) {
      close();
      return router.refresh();
    }
    setError(fieldErrors(result?.error).reason ?? "");
    setFailure(
      errorMessage(result?.error, "That could not be confirmed. Try again."),
    );
    if (result?.response.status === 409) router.refresh();
  }

  return (
    <>
      <Button
        variant={action === "suspend" ? "danger" : "primary"}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`${label} ${user.full_name}?`}
        description={CONSEQUENCE[action][user.type]}
        actions={
          <>
            <Button variant="secondary" disabled={pending} onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="account-action"
              variant={action === "suspend" ? "danger" : "primary"}
              loading={pending}
            >
              {label}
            </Button>
          </>
        }
      >
        <form id="account-action" onSubmit={submit} className="space-y-3">
          <Field
            label="Reason"
            hint="Kept in the record of decisions. Only admins see it."
            error={error}
          >
            {(control) => (
              <Textarea
                {...control}
                value={reason}
                maxLength={1000}
                disabled={pending}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </Field>
          {failure && <Alert>{failure}</Alert>}
        </form>
      </Dialog>
    </>
  );
}
