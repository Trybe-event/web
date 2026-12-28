"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { Alert, Button, Dialog, Field, Textarea } from "@/components/ui";
import { errorMessage, fieldErrors } from "@/lib/api/client";

// ReasonAction is a decision button: it asks for a reason and a confirmation, sends both,
// then reloads the page. Sending twice is safe: the API refuses the second.
export function ReasonAction({
  label,
  title,
  description,
  hint,
  danger,
  send,
}: {
  label: string;
  title: string;
  description: string;
  hint: string;
  danger?: boolean;
  send: (reason: string) => Promise<{ response: Response; error?: unknown }>;
}) {
  const router = useRouter();
  // A page can hold several of these; each button must submit its own form.
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState(false);
  const variant = danger ? "danger" : "primary";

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
    const result = await send(reason.trim()).catch(() => undefined);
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
      <Button variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={title}
        description={description}
        actions={
          <>
            <Button variant="secondary" disabled={pending} onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              variant={variant}
              loading={pending}
            >
              {label}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={submit} className="space-y-3">
          <Field label="Reason" hint={hint} error={error}>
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
