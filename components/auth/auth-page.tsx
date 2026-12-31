import Link from "next/link";
import { redirect } from "next/navigation";

import { workspacePath, type AccountType } from "@/lib/account";
import { loadPlatform } from "@/lib/platform";
import { routes, withEventParam, withTeamParam } from "@/lib/routes";
import { getSession } from "@/lib/session";

import { AuthForm } from "./auth-form";
import { AuthShell } from "./auth-shell";
import { TermsConsent } from "@/components/legal/legal-notice";

// An attendee arriving from an event keeps that event through sign-in and sign-up
// (web#7, web#8): the slug travels in the query and Clerk's redirect carries it on.
export async function AuthPage({
  type,
  mode,
  eventSlug,
  inviteId,
}: {
  type: AccountType;
  mode: "sign-in" | "sign-up";
  eventSlug?: string;
  inviteId?: string;
}) {
  const sessionState = await getSession();
  // The invitation page knows what to say to every signed-in visitor.
  if (
    inviteId &&
    (sessionState.kind === "bound" || sessionState.kind === "unbound")
  )
    redirect(routes.teamInvite(inviteId));
  if (sessionState.kind === "bound")
    redirect(
      eventSlug && sessionState.account.type === "attendee"
        ? routes.eventLanding(eventSlug)
        : workspacePath(sessionState.account.type),
    );
  // The person already chose attendee or organizer by opening this page, so a new
  // sign-in goes straight to that type's completion step, never back to the chooser.
  if (sessionState.kind === "unbound")
    redirect(withEventParam(`${workspacePath(type)}/complete`, eventSlug));
  const isSignUp = mode === "sign-up";
  const paused =
    isSignUp &&
    !inviteId &&
    sessionState.kind === "signed-out" &&
    !(await loadPlatform()).signups_open;
  const isBusinessSignup = isSignUp && type === "organizer" && !inviteId;
  const workspaceRoute = workspacePath(type);
  const introduction = (
    <>
      <span className="eyebrow">
        {type === "organizer" ? "ORGANIZER" : "ATTENDEE"} ACCOUNT
      </span>
      <h2>
        {inviteId
          ? "Join your team"
          : isBusinessSignup
            ? "Tell us about your business"
            : isSignUp
              ? "Make room for possibility."
              : "Good to see you again."}
      </h2>
      <p className="auth-intro">
        {inviteId
          ? "Use the email address your invitation was sent to."
          : isBusinessSignup
            ? "Use the registered business details associated with your business."
            : isSignUp
              ? `Create your ${type} account and get started.`
              : `Sign in to your ${type} workspace.`}
      </p>
    </>
  );
  return (
    <AuthShell type={type}>
      {sessionState.kind !== "signed-out" && introduction}
      {paused ? (
        <>
          <h2>New sign-ups are paused.</h2>
          <p className="auth-intro">
            You can&apos;t create an account right now. Please try again later.
          </p>
        </>
      ) : sessionState.kind === "unconfigured" ? (
        <div className="auth-unavailable">
          {isBusinessSignup &&
            [
              "Registered business name",
              "Contact first name",
              "Contact last name",
              "Phone number",
            ].map((label) => (
              <div key={label}>
                <label htmlFor={`preview-${label.replaceAll(" ", "-")}`}>
                  {label}
                </label>
                <input id={`preview-${label.replaceAll(" ", "-")}`} disabled />
              </div>
            ))}
          <label htmlFor="preview-email">Email address</label>
          <input
            id="preview-email"
            type="email"
            disabled
            placeholder="you@example.com"
          />
          <label htmlFor="preview-password">Password</label>
          <input
            id="preview-password"
            type="password"
            disabled
            placeholder="Enter your password"
          />
          {isSignUp && <TermsConsent checked={false} />}
          <button type="button" className="primary-button" disabled>
            {isSignUp ? "Create account" : "Sign in"}
          </button>
          <p role="status">
            Account access is being prepared. Please check back shortly.
          </p>
          {process.env.NODE_ENV !== "production" && (
            <p className="setup-note">
              Local setup: add Clerk keys to <code>.env.local</code>. No sign-in
              is simulated.
            </p>
          )}
        </div>
      ) : sessionState.kind === "unavailable" ? (
        <div className="notice" role="alert">
          <h3>We couldn&apos;t reach your workspace.</h3>
          <p>Your account has not been changed. Please try again shortly.</p>
          <Link
            href={withTeamParam(
              withEventParam(`${workspaceRoute}/${mode}`, eventSlug),
              inviteId,
            )}
          >
            Try again
          </Link>
        </div>
      ) : (
        <AuthForm
          type={type}
          mode={mode}
          eventSlug={eventSlug}
          inviteId={inviteId}
          introduction={introduction}
        />
      )}
      <p className="auth-alternative">
        {isSignUp ? "Already have an account?" : "New to Trybe?"}{" "}
        <Link
          href={withTeamParam(
            withEventParam(
              `${workspaceRoute}/${isSignUp ? "sign-in" : "sign-up"}`,
              eventSlug,
            ),
            inviteId,
          )}
        >
          {isSignUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </AuthShell>
  );
}
