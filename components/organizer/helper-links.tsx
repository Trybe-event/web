"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Alert, Button, Card, Field, Input, useToast } from "@/components/ui";
import { api, errorMessage, fieldErrors, type Schemas } from "@/lib/api/client";
import { helperLink } from "@/lib/team";

const OFFLINE = "Could not reach Trybe. Try again.";

// null means the links could not be loaded.
async function fetchLinks(eventId: string) {
  const result = await api
    .GET("/organizer/events/{eventId}/scanners", {
      params: { path: { eventId } },
    })
    .catch(() => undefined);
  return result?.data?.items ?? null;
}

// HelperLinks makes and removes check-in links for people at the door who have no account.
export function HelperLinks({ eventId }: { eventId: string }) {
  const toast = useToast();
  const [links, setLinks] = useState<Schemas["Scanner"][] | null>([]);
  const [created, setCreated] = useState<Schemas["ScannerCreated"] | null>(
    null,
  );
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetchLinks(eventId).then(setLinks);
  }, [eventId]);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNameError("");
    setFailure("");
    const result = await api
      .POST("/organizer/events/{eventId}/scanners", {
        params: { path: { eventId } },
        body: { name },
      })
      .catch(() => undefined);
    if (result?.data) {
      setCreated(result.data);
      setName("");
      setLinks(await fetchLinks(eventId));
    } else {
      const field = fieldErrors(result?.error).name;
      if (field) setNameError(field);
      else setFailure(result ? errorMessage(result.error) : OFFLINE);
    }
    setBusy(false);
  }

  async function remove(link: Schemas["Scanner"]) {
    setBusy(true);
    setFailure("");
    const result = await api
      .DELETE("/organizer/scanners/{scannerId}", {
        params: { path: { scannerId: link.id } },
      })
      .catch(() => undefined);
    if (result?.response.ok) {
      if (created?.id === link.id) setCreated(null);
      toast(`The link for ${link.name} no longer works.`);
      setLinks(await fetchLinks(eventId));
    } else setFailure(result ? errorMessage(result.error) : OFFLINE);
    setBusy(false);
  }

  const url = created ? helperLink(window.location.origin, created.token) : "";
  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="text-lg font-bold">Check-in helpers</h2>
        <p className="text-sm text-muted">
          Give someone at the door a link and a PIN. They can check people in at
          this event and see nothing else.
        </p>
      </div>
      {created && (
        <Alert tone="success">
          <strong>Link for {created.name}.</strong> Copy both now: they
          can&apos;t be shown again. Send the PIN separately from the link.
          <span className="mt-2 block break-all">{url}</span>
          <span className="mt-1 block">
            PIN: <strong className="tracking-widest">{created.pin}</strong>
          </span>
          <Button
            className="mt-3"
            variant="secondary"
            size="sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                toast("Link copied.");
              } catch {
                toast(
                  "Copying is blocked in this browser. Select the link to copy it.",
                );
              }
            }}
          >
            Copy link
          </Button>
        </Alert>
      )}
      {links === null && (
        <Alert>Your helper links could not be loaded. Reload the page.</Alert>
      )}
      {links && links.length > 0 && (
        <ul className="divide-y divide-line">
          {links.map((link) => (
            <li
              key={link.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2"
            >
              <span className="min-w-0 break-words">
                {link.name}
                {link.locked && (
                  <span className="block text-xs text-danger">
                    Locked after 5 wrong PINs. Remove it and make a new link.
                  </span>
                )}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                aria-label={`Remove the link for ${link.name}`}
                onClick={() => void remove(link)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form className="space-y-3" onSubmit={create} noValidate>
        <Field label="Helper or entrance name" error={nameError}>
          {(props) => (
            <Input
              {...props}
              placeholder="Main entrance"
              maxLength={60}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <div aria-live="polite">{failure && <Alert>{failure}</Alert>}</div>
        <Button type="submit" variant="secondary" disabled={busy}>
          Make a link
        </Button>
      </form>
    </Card>
  );
}
