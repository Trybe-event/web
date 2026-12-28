"use client";

import { useEffect, useState, type FormEvent } from "react";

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
import { api, errorMessage, fieldErrors, type Schemas } from "@/lib/api/client";
import { ROLE_HELP, ROLE_LABELS, type TeamRole } from "@/lib/team";

const ROLES: TeamRole[] = ["admin", "viewer"];
const OFFLINE = "Could not reach Trybe. Try again.";
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en", { dateStyle: "medium" });

// null means the team could not be loaded.
async function fetchTeam() {
  const result = await api.GET("/organizer/team").catch(() => undefined);
  return result?.data ?? null;
}

// OrganizerTeam is where the owner invites people and changes or ends their access.
export function OrganizerTeam({ ownerName }: { ownerName: string }) {
  const toast = useToast();
  const [team, setTeam] = useState<Schemas["Team"] | null>();
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(
    null,
  );

  useEffect(() => {
    void fetchTeam().then(setTeam);
  }, []);

  // Runs one change, then shows the team as the server now has it.
  async function change(
    request: () => Promise<{ response: Response; error?: unknown }>,
    done: string,
  ) {
    setBusy(true);
    setFailure("");
    const result = await request().catch(() => undefined);
    if (result?.response.ok) {
      toast(done);
      setTeam(await fetchTeam());
    } else setFailure(result ? errorMessage(result.error) : OFFLINE);
    setBusy(false);
  }

  return (
    <>
      <Card>
        <h2 className="text-base font-semibold">Your team</h2>
        <p className="mt-1 text-sm text-muted">
          People who help run your events with their own sign-in.
        </p>
        {(failure || team === null) && (
          <div className="mt-4">
            <Alert>
              {failure || "Your team could not be loaded. Reload the page."}
            </Alert>
          </div>
        )}
        <ul className="mt-4 divide-y divide-line">
          <li className="flex flex-wrap items-center justify-between gap-3 py-3">
            <strong className="break-words">{ownerName}</strong>
            <span className="text-sm text-muted">{ROLE_LABELS.owner}</span>
          </li>
          {team?.members.map((member) => (
            <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <strong className="break-words">{member.full_name}</strong>
                <p className="text-xs text-muted">
                  Joined {day(member.joined_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  aria-label={`Role for ${member.full_name}`}
                  value={member.role}
                  disabled={busy}
                  onChange={(event) => {
                    const role = event.target.value as TeamRole;
                    void change(
                      () =>
                        api.PATCH("/organizer/team/members/{memberId}", {
                          params: { path: { memberId: member.id } },
                          body: { role },
                        }),
                      `${member.full_name} is now ${role === "admin" ? "an admin" : "a viewer"}.`,
                    );
                  }}
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </Select>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  aria-label={`Remove ${member.full_name}`}
                  onClick={() =>
                    setRemoving({ id: member.id, name: member.full_name })
                  }
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
          {team?.invites.map((invite) => (
            <li
              key={invite.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <span className="break-all">{invite.email}</span>
                <p className="text-xs text-muted">
                  Invited as {ROLE_LABELS[invite.role].toLowerCase()}. Works
                  until {day(invite.expires_at)}.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                aria-label={`Cancel the invitation to ${invite.email}`}
                onClick={() =>
                  void change(
                    () =>
                      api.DELETE("/organizer/team/invites/{inviteId}", {
                        params: { path: { inviteId: invite.id } },
                      }),
                    "Invitation cancelled.",
                  )
                }
              >
                Cancel invitation
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      <InviteForm onSent={async () => setTeam(await fetchTeam())} />
      <p className="text-sm text-muted">
        Need help at the door only? Open an event, then Attendance, to make a
        check-in link with a PIN. The helper needs no account.
      </p>
      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.name ?? ""}?`}
        description="They lose access to your business straight away. Their past work stays. You can invite them again later."
        actions={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Keep
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const { id, name } = removing!;
                setRemoving(null);
                void change(
                  () =>
                    api.DELETE("/organizer/team/members/{memberId}", {
                      params: { path: { memberId: id } },
                    }),
                  `${name} was removed.`,
                );
              }}
            >
              Remove
            </Button>
          </>
        }
      />
    </>
  );
}

function InviteForm({ onSent }: { onSent: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("admin");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setErrors({});
    setNotice(null);
    const result = await api
      .POST("/organizer/team/invites", { body: { email, role } })
      .catch(() => undefined);
    if (result?.data) {
      setNotice({
        tone: "success",
        text: `We're emailing ${result.data.email}. The invitation works for 7 days, and only with that email.`,
      });
      setEmail("");
      await onSent();
    } else {
      const fields = fieldErrors(result?.error);
      setErrors(fields);
      if (!Object.keys(fields).length)
        setNotice({
          tone: "danger",
          text: result ? errorMessage(result.error) : OFFLINE,
        });
    }
    setSending(false);
  }

  return (
    <Card>
      <h2 className="text-base font-semibold">Invite someone</h2>
      <p className="mt-1 text-sm text-muted">
        Use an email that is new to Trybe. Someone with an attendee account
        needs a second email.
      </p>
      <form className="mt-4 space-y-4" onSubmit={submit} noValidate>
        <Field label="Email" error={errors.email}>
          {(props) => (
            <Input
              {...props}
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </Field>
        <Field label="Role" hint={ROLE_HELP[role]} error={errors.role}>
          {(props) => (
            <Select
              {...props}
              value={role}
              onChange={(event) => setRole(event.target.value as TeamRole)}
            >
              {ROLES.map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABELS[value]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div aria-live="polite">
          {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        </div>
        <Button type="submit" loading={sending}>
          Send invitation
        </Button>
      </form>
    </Card>
  );
}
