"use client";

import { UserProfile } from "@clerk/nextjs";

import { SignOut } from "@/components/auth/sign-out";

// The admin console needs a session signed in with a second factor. This screen
// explains it and embeds Clerk's own security settings to add an authenticator app.
export function TwoStepSetup() {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Turn on two-step verification</h1>
        <p className="text-sm text-muted">
          The admin console needs it, so a stolen password alone cannot open it.
        </p>
      </header>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>
          Below, open <strong>Security</strong> and add an authenticator app.
        </li>
        <li>Sign out, then sign in again with the code from the app.</li>
      </ol>
      <SignOut />
      <UserProfile routing="hash" />
    </div>
  );
}
