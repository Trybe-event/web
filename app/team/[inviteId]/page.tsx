import type { Metadata } from "next";
import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignOut } from "@/components/auth/sign-out";
import { AcceptInvite } from "@/components/team/accept-invite";
import { Alert, ButtonLink } from "@/components/ui";
import { workspacePath } from "@/lib/account";
import { serverApi } from "@/lib/api/server";
import { parseTeamParam, routes, withTeamParam } from "@/lib/routes";
import { getSession } from "@/lib/session";
import { ROLE_HELP, ROLE_LABELS } from "@/lib/team";

export const metadata: Metadata = {
  title: "Team invitation",
  robots: { index: false, follow: false },
};

async function loadInvite(inviteId: string | undefined) {
  if (!inviteId) return "gone";
  const result = await (
    await serverApi()
  )
    .GET("/team-invites/{inviteId}", {
      params: { path: { inviteId } },
      signal: AbortSignal.timeout(8000),
    })
    .catch(() => undefined);
  if (result?.data) return result.data;
  return result?.response.status === 404 ? "gone" : "unavailable";
}

// The page a teammate opens from their invitation email, before and after signing up.
export default async function TeamInvitePage({
  params,
}: {
  params: Promise<{ inviteId: string }>;
}) {
  const inviteId = parseTeamParam((await params).inviteId);
  const [invite, session] = await Promise.all([
    loadInvite(inviteId),
    getSession(),
  ]);

  if (invite === "gone")
    return (
      <AuthShell type="organizer">
        <h2>This invitation no longer works.</h2>
        <p className="auth-intro">
          It was already used, cancelled, or is more than 7 days old. Ask for a
          new one, or open your workspace if you have joined.
        </p>
        <ButtonLink href="/organizer">Open my workspace</ButtonLink>
      </AuthShell>
    );
  if (
    invite === "unavailable" ||
    session.kind === "unavailable" ||
    session.kind === "unconfigured"
  )
    return (
      <AuthShell type="organizer">
        <h2>We couldn&apos;t open your invitation.</h2>
        <p className="auth-intro">
          Nothing has changed. Please try again shortly.
        </p>
        <Link href={inviteId ? routes.teamInvite(inviteId) : "/"}>
          Try again
        </Link>
      </AuthShell>
    );

  const user = session.kind === "unbound" ? await currentUser() : null;
  return (
    <AuthShell type="organizer">
      <span className="eyebrow">TEAM INVITATION</span>
      <h2 className="break-words">Join {invite.organization}</h2>
      <p className="auth-intro">
        Your role: <strong>{ROLE_LABELS[invite.role]}</strong>.{" "}
        {ROLE_HELP[invite.role]}
      </p>
      {session.kind === "signed-out" && (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Use the email address the invitation was sent to.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={withTeamParam(routes.organizerSignUp, inviteId)}>
              Create my sign-in
            </ButtonLink>
            <ButtonLink
              variant="secondary"
              href={withTeamParam(routes.organizerSignIn, inviteId)}
            >
              I already have one
            </ButtonLink>
          </div>
        </div>
      )}
      {session.kind === "unbound" && (
        <AcceptInvite
          inviteId={inviteId!}
          email={user?.primaryEmailAddress?.emailAddress ?? ""}
          defaultName={[user?.firstName, user?.lastName]
            .filter(Boolean)
            .join(" ")}
        />
      )}
      {session.kind === "bound" && (
        <div className="space-y-4">
          <Alert>
            You&apos;re signed in to a Trybe account already. Each email works
            with one account, so sign out and open this invitation again with
            the email it was sent to.
          </Alert>
          <div className="flex flex-wrap items-center gap-3">
            <SignOut />
            <Link href={workspacePath(session.account.type)}>
              Go to my workspace
            </Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
