"use client";

import { useState, useTransition } from "react";

import {
  endMaintenance,
  planMaintenance,
} from "@/app/admin/(workspace)/settings/actions";
import {
  Alert,
  Button,
  Card,
  Dialog,
  Field,
  Input,
  Select,
  useToast,
} from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import { duration, maintenanceState } from "@/lib/maintenance";
import { useNow } from "@/lib/use-now";

const STARTS = [0, 15, 30, 60, 120, 360, 720, 1440, 2880];
const LASTS = [15, 30, 60, 120, 240, 480];
const label = (minutes: number) =>
  minutes ? duration(minutes * 60_000) : "Right away";

// Plans maintenance, counts down to it and reopens Trybe.
export function MaintenanceCard({
  maintenance,
  now: serverNow,
}: {
  maintenance: Schemas["Maintenance"] | null;
  now: number;
}) {
  const toast = useToast();
  const [saving, startSaving] = useTransition();
  const [failure, setFailure] = useState<string>();
  const [message, setMessage] = useState("");
  const [starts, setStarts] = useState(60);
  const [lasts, setLasts] = useState(60);
  const [confirming, setConfirming] = useState(false);
  const now = useNow(serverNow, maintenance !== null);
  const state = maintenance && maintenanceState(maintenance, now);

  function run(send: () => Promise<string | undefined>, done: string) {
    setConfirming(false);
    startSaving(async () => {
      const text = await send().catch(
        () => "Your change wasn't saved. Try again.",
      );
      setFailure(text);
      if (!text) toast(done);
    });
  }

  return (
    <Card>
      <h2 className="text-base font-semibold">Maintenance</h2>
      <p className="mt-1 text-sm text-muted">
        Everyone gets a notification and a countdown. When it reaches zero,
        people can look around but not change anything, until you reopen Trybe.
        Checking guests in at an event keeps working, and so does this admin
        area.
      </p>
      {maintenance && state ? (
        <div className="mt-4 space-y-4">
          <p className="text-sm break-words">
            <strong>{maintenance.message}</strong>
            <br />
            {state.started
              ? `Trybe is closed. ${state.backIn ? `People were told to expect it back in ${state.backIn}.` : "The time people were told has passed."}`
              : `Starts in ${state.startsIn}, for about ${state.lasts}.`}
          </p>
          <Button
            variant={state.started ? "primary" : "secondary"}
            disabled={saving}
            onClick={() =>
              run(
                endMaintenance,
                state.started ? "Trybe is open." : "Maintenance is cancelled.",
              )
            }
          >
            {state.started ? "Reopen Trybe" : "Cancel maintenance"}
          </Button>
        </div>
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setConfirming(true);
          }}
        >
          <Field label="What is it for?" hint="For example: Network upgrade.">
            {(props) => (
              <Input
                {...props}
                maxLength={200}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts in">
              {(props) => (
                <Select
                  {...props}
                  value={starts}
                  onChange={(event) => setStarts(Number(event.target.value))}
                >
                  {STARTS.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {label(minutes)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Lasts about">
              {(props) => (
                <Select
                  {...props}
                  value={lasts}
                  onChange={(event) => setLasts(Number(event.target.value))}
                >
                  {LASTS.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {label(minutes)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <Button type="submit" disabled={saving || !message.trim()}>
            Plan maintenance
          </Button>
        </form>
      )}
      {failure && (
        <div className="mt-4">
          <Alert>{failure}</Alert>
        </div>
      )}
      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={starts ? "Plan this maintenance?" : "Close Trybe now?"}
        description={`Everyone is notified now. ${starts ? `In ${label(starts)}` : "Right away"}, nobody but administrators can change anything, apart from checking guests in. Trybe stays closed until you reopen it here.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                run(async () => {
                  const text = await planMaintenance({
                    message,
                    starts_in_minutes: starts,
                    lasts_minutes: lasts,
                  });
                  if (!text) setMessage("");
                  return text;
                }, "Everyone has been told.")
              }
            >
              {starts ? "Plan and notify" : "Close and notify"}
            </Button>
          </>
        }
      />
    </Card>
  );
}
