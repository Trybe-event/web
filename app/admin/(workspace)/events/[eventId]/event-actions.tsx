"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ReasonAction } from "@/components/admin/reason-action";
import { Alert, Button } from "@/components/ui";
import { api, errorMessage, type Schemas } from "@/lib/api/client";

// EventActions takes an event down or puts it back, after a reason, and turns featuring
// on or off in one press.
export function EventActions({
  event,
  canFeature,
}: {
  event: Schemas["AdminEvent"];
  canFeature: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const down = event.status === "taken_down";
  const send = (
    action: "take_down" | "put_back" | "feature" | "unfeature",
    reason?: string,
  ) =>
    api.POST("/admin/events/{eventId}/actions", {
      params: { path: { eventId: event.id } },
      body: { action, reason },
    });

  async function toggleFeatured() {
    setPending(true);
    setFailure("");
    const result = await send(event.featured ? "unfeature" : "feature").catch(
      () => undefined,
    );
    setPending(false);
    if (!result?.response.ok)
      setFailure(
        errorMessage(result?.error, "That could not be confirmed. Try again."),
      );
    router.refresh();
  }

  return (
    <>
      {(event.featured || canFeature) && (
        <Button variant="secondary" loading={pending} onClick={toggleFeatured}>
          {event.featured ? "Stop featuring" : "Feature"}
        </Button>
      )}
      <ReasonAction
        key={event.status}
        label={down ? "Put back" : "Take down"}
        title={`${down ? "Put back" : "Take down"} ${event.name}?`}
        description={
          down
            ? "Its page, registrations and attendees come back exactly as they were."
            : "Its page stops opening, and registration, check-in, networking and emails stop. Attendees no longer see it. You can put it back later."
        }
        hint="The organizer sees this. Don't name anyone who reported it."
        danger={!down}
        send={(reason) => send(down ? "put_back" : "take_down", reason)}
      />
      {failure && (
        <div className="basis-full">
          <Alert>{failure}</Alert>
        </div>
      )}
    </>
  );
}
