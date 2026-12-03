"use client";

import { useUser } from "@clerk/nextjs";
import QRCode from "qrcode";
import { useState } from "react";

import { SignOut } from "@/components/auth/sign-out";
import { Alert, Button, Card, Field, Input } from "@/components/ui";

type Step =
  | { kind: "start" }
  | { kind: "scan"; qr: string; secret: string }
  | { kind: "done"; backupCodes: string[] };

// The admin console needs a session signed in with a second factor. Trybe uses its own
// screens with Clerk's functions (the site does not load Clerk's UI): add an
// authenticator app here, then sign out and sign in again with its code.
export function TwoStepSetup() {
  const { user, isLoaded } = useUser();
  const [step, setStep] = useState<Step>({ kind: "start" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function start() {
    if (!user) return;
    setBusy(true);
    setProblem(null);
    try {
      const totp = await user.createTOTP();
      if (!totp.uri || !totp.secret) throw new Error("no secret");
      setStep({
        kind: "scan",
        qr: await QRCode.toDataURL(totp.uri, { margin: 2, width: 220 }),
        secret: totp.secret,
      });
    } catch {
      setProblem("The authenticator could not be set up. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!user || !/^\d{6}$/.test(code)) {
      setProblem("Enter the 6-digit code from the app.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const totp = await user.verifyTOTP({ code });
      setStep({ kind: "done", backupCodes: totp.backupCodes ?? [] });
    } catch {
      setProblem("That code did not match. Check the app and try again.");
    } finally {
      setBusy(false);
    }
  }

  const enrolled = isLoaded && user?.totpEnabled && step.kind !== "done";

  return (
    <div className="max-w-md space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Turn on two-step verification</h1>
        <p className="text-sm text-muted">
          The admin console needs it, so a stolen password alone cannot open it.
        </p>
      </header>

      {problem && <Alert>{problem}</Alert>}

      {enrolled ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm">
            Your authenticator app is set up. Sign out, then sign in again with
            its code to open the console.
          </p>
          <SignOut />
        </Card>
      ) : step.kind === "start" ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm">
            You need an authenticator app on your phone, such as Google
            Authenticator or 1Password.
          </p>
          <Button loading={busy} disabled={!isLoaded} onClick={start}>
            Set up authenticator app
          </Button>
        </Card>
      ) : step.kind === "scan" ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm">Scan this code with the app.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL QR code */}
          <img
            src={step.qr}
            alt="QR code for your authenticator app"
            width={220}
            height={220}
            className="rounded-lg bg-white"
          />
          <p className="text-xs text-muted">
            Can&apos;t scan? Enter this key instead:{" "}
            <code className="break-all">{step.secret}</code>
          </p>
          <Field label="6-digit code from the app">
            {(props) => (
              <Input
                {...props}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.trim())}
              />
            )}
          </Field>
          <Button loading={busy} onClick={confirm}>
            Turn on
          </Button>
        </Card>
      ) : (
        <Card className="space-y-3 p-4">
          <p className="text-sm font-semibold">Two-step verification is on.</p>
          {step.backupCodes.length > 0 && (
            <>
              <p className="text-sm">
                Save these backup codes somewhere safe. Each one signs you in
                once if you lose your phone. They are shown only now.
              </p>
              <ul className="grid grid-cols-2 gap-1 font-mono text-sm">
                {step.backupCodes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}
          <p className="text-sm">
            Now sign out and sign in again with the app&apos;s code.
          </p>
          <SignOut />
        </Card>
      )}
    </div>
  );
}
