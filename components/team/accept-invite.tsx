"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { SignOut } from "@/components/auth/sign-out";
import { Alert, Button, Field, Input } from "@/components/ui";
import { api, errorMessage, fieldErrors } from "@/lib/api/client";

export function AcceptInvite({
  inviteId,
  email,
  defaultName,
}: {
  inviteId: string;
  email: string;
  defaultName: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [nameError, setNameError] = useState("");
  const [failure, setFailure] = useState("");
  const [joining, setJoining] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setJoining(true);
    setNameError("");
    setFailure("");
    const result = await api
      .POST("/team-invites/{inviteId}/accept", {
        params: { path: { inviteId } },
        body: { full_name: name },
        signal: AbortSignal.timeout(15000),
      })
      .catch(() => undefined);
    if (result?.response.ok) {
      router.push("/organizer");
      return;
    }
    const field = fieldErrors(result?.error).full_name;
    if (field) setNameError(field);
    else
      setFailure(
        result
          ? errorMessage(result.error)
          : "Could not reach Trybe. Try again.",
      );
    setJoining(false);
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {email && (
        <p className="text-sm text-muted">
          Signed in as <span className="break-all">{email}</span>.
        </p>
      )}
      <Field
        label="Your name"
        hint="Your team sees this next to what you do."
        error={nameError}
      >
        {(props) => (
          <Input
            {...props}
            autoComplete="name"
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
      <p className="text-sm text-muted">
        This sign-in will belong to this team. It can&apos;t also be used as an
        attendee or for another business.
      </p>
      <div aria-live="polite">{failure && <Alert>{failure}</Alert>}</div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={joining}>
          Join the team
        </Button>
        <SignOut />
      </div>
    </form>
  );
}
