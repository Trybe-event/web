"use client";

import {
  useCallback,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";

import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, errorMessage } from "@/lib/api/client";
import { checkInOutcome, PassScanner, type Outcome } from "./pass-scanner";

const OFFLINE = "Could not reach Trybe. Try again.";

function onHashChange(changed: () => void) {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

// HelperCheckIn asks for the PIN, then scans passes. The token and PIN stay in this tab's
// memory and go with every check-in, so a removed link stops working at once.
export function HelperCheckIn() {
  const token = useSyncExternalStore(
    onHashChange,
    () => window.location.hash.slice(1),
    () => null,
  );
  const [pin, setPin] = useState("");
  const [opened, setOpened] = useState<{
    name: string;
    event_name: string;
  } | null>(null);
  const [failure, setFailure] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);

  async function open(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure("");
    const result = await api
      .POST("/scanner/open", { body: { token: token ?? "", pin } })
      .catch(() => undefined);
    if (result?.data) setOpened(result.data);
    else setFailure(result ? errorMessage(result.error) : OFFLINE);
    setBusy(false);
  }

  const checkIn = useCallback(
    async (code: string) => {
      setBusy(true);
      const result = await api
        .POST("/scanner/check-ins", {
          body: { token: token ?? "", pin, code },
          signal: AbortSignal.timeout(15000),
        })
        .catch(() => undefined);
      setOutcome(
        result?.data
          ? checkInOutcome(result.data)
          : {
              tone: "danger",
              text: result ? errorMessage(result.error) : OFFLINE,
            },
      );
      setBusy(false);
      return result !== undefined;
    },
    [token, pin],
  );

  if (token === null) return null;
  if (!token)
    return (
      <Card>
        <h1 className="text-xl font-bold">This link is incomplete</h1>
        <p className="mt-2 text-sm text-muted">
          Open the full link the organizer sent you.
        </p>
      </Card>
    );
  if (opened)
    return (
      <PassScanner
        heading={
          <>
            <h1 className="break-words text-xl font-bold">
              {opened.event_name}
            </h1>
            <p className="text-sm text-muted">Checking in as {opened.name}</p>
          </>
        }
        checkIn={checkIn}
        busy={busy}
        outcome={outcome}
      />
    );
  return (
    <Card>
      <h1 className="text-xl font-bold">Check people in</h1>
      <form className="mt-4 space-y-4" onSubmit={open} noValidate>
        <Field label="PIN" hint="The 6 digits the organizer gave you.">
          {(props) => (
            <Input
              {...props}
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(event) => setPin(event.target.value)}
            />
          )}
        </Field>
        <div aria-live="polite">{failure && <Alert>{failure}</Alert>}</div>
        <Button type="submit" loading={busy} disabled={pin.length !== 6}>
          Start
        </Button>
      </form>
    </Card>
  );
}
