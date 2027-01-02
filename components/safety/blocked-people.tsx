"use client";

import { useEffect, useState } from "react";

import { Alert, Button, Card, Skeleton, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/api/client";

// The people the attendee blocked, with the way to unblock each. Unblocking doesn't
// reconnect anyone.
export function BlockedPeople() {
  const toast = useToast();
  const [people, setPeople] =
    useState<{ attendee_id: string; full_name: string }[]>();
  const [pending, setPending] = useState<string>();
  const [failure, setFailure] = useState("");

  useEffect(() => {
    let active = true;
    api
      .GET("/blocks")
      .catch(() => undefined)
      .then((result) => {
        if (!active) return;
        if (result?.data) setPeople(result.data.items);
        else
          setFailure(
            errorMessage(
              result?.error,
              "We couldn't load the people you've blocked. Reload the page to try again.",
            ),
          );
      });
    return () => {
      active = false;
    };
  }, []);

  async function unblock(person: { attendee_id: string; full_name: string }) {
    setPending(person.attendee_id);
    setFailure("");
    const result = await api
      .DELETE("/blocks/{attendeeId}", {
        params: { path: { attendeeId: person.attendee_id } },
      })
      .catch(() => undefined);
    setPending(undefined);
    if (!result?.response.ok)
      return setFailure(
        errorMessage(
          result?.error,
          `We couldn't unblock ${person.full_name}. Try again.`,
        ),
      );
    setPeople((held) =>
      held?.filter((p) => p.attendee_id !== person.attendee_id),
    );
    toast(`${person.full_name} is unblocked`);
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Blocked people</h2>
      <p className="text-muted">
        They can&apos;t message you or find your profile. Unblocking someone
        doesn&apos;t reconnect you; either of you can send a new request.
      </p>
      {failure && <Alert>{failure}</Alert>}
      {!people && !failure && <Skeleton className="h-11" />}
      {people?.length === 0 && (
        <p className="text-sm">You haven&apos;t blocked anyone.</p>
      )}
      {people && people.length > 0 && (
        <ul className="divide-y divide-line">
          {people.map((person) => (
            <li
              key={person.attendee_id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span className="min-w-0 truncate font-semibold">
                {person.full_name}
              </span>
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Unblock ${person.full_name}`}
                loading={pending === person.attendee_id}
                disabled={pending !== undefined}
                onClick={() => void unblock(person)}
              >
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
