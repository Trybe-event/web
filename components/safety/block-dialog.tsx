"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Alert, Button, Dialog } from "@/components/ui";
import { api, errorMessage } from "@/lib/api/client";

type Person = { id: string; name: string };

// BlockDialog asks before blocking. It is open while there is a person.
export function BlockDialog({
  person,
  onClose,
  onBlocked,
}: {
  person?: Person;
  onClose: () => void;
  onBlocked: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");

  function close() {
    setFailure("");
    onClose();
  }

  async function confirm() {
    if (!person) return;
    setPending(true);
    setFailure("");
    const result = await api
      .POST("/blocks", { body: { attendee_id: person.id } })
      .catch(() => undefined);
    setPending(false);
    if (!result?.response.ok)
      return setFailure(
        errorMessage(result?.error, "We couldn't block them. Try again."),
      );
    onBlocked();
    close();
  }

  return (
    <Dialog
      open={Boolean(person)}
      onClose={close}
      title={`Block ${person?.name ?? ""}?`}
      description="They won't be able to message you or find your profile. You'll be disconnected, and any chat with them will leave your inbox. You can unblock them in your privacy settings."
      actions={
        <>
          <Button variant="secondary" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={pending}
            onClick={() => void confirm()}
          >
            Block
          </Button>
        </>
      }
    >
      {failure && <Alert>{failure}</Alert>}
    </Dialog>
  );
}

// BlockButton blocks the person whose page this is, then leaves it: the page is no
// longer theirs to see.
export function BlockButton({
  person,
  leaveTo,
}: {
  person: Person;
  leaveTo: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <Ban size={14} aria-hidden="true" /> Block this person
      </Button>
      <BlockDialog
        person={open ? person : undefined}
        onClose={() => setOpen(false)}
        onBlocked={() => router.replace(leaveTo)}
      />
    </>
  );
}
