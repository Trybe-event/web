"use client";

import QRCode from "qrcode";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, errorMessage, fieldErrors } from "@/lib/api/client";

// The admin console needs this session to pass Trybe's own authenticator check. An
// administrator without an authenticator adds one here, but only while a Trybe operator
// has opened a setup window for them (the API refuses otherwise).
export function TwoStepCheck({ mode }: { mode: "challenge" | "setup" }) {
  const router = useRouter();
  const [scan, setScan] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setProblem(null);
    try {
      const { data, error } = await api.POST("/admin/two-step/setup");
      if (!data) throw error;
      setScan({
        qr: await QRCode.toDataURL(data.uri, { margin: 2, width: 220 }),
        secret: data.secret,
      });
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setProblem("Enter the 6-digit code from the app.");
      return;
    }
    setBusy(true);
    setProblem(null);
    const path =
      mode === "setup" ? "/admin/two-step/confirm" : "/admin/two-step/verify";
    const { error } = await api.POST(path, { body: { code } });
    if (!error) {
      router.refresh();
      return;
    }
    setProblem(fieldErrors(error).code ?? errorMessage(error));
    setCode("");
    setBusy(false);
  }

  const codeForm = (
    <form onSubmit={submit} className="space-y-3">
      <Field label="6-digit code from the app">
        {(props) => (
          <Input
            {...props}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            // Apps show codes as "123 456": keep the digits of a pasted code.
            onChange={(e) =>
              setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
            }
          />
        )}
      </Field>
      <Button type="submit" loading={busy}>
        {mode === "setup" ? "Turn on" : "Continue"}
      </Button>
    </form>
  );

  return (
    <div className="max-w-md space-y-4">
      <header>
        <h1 className="text-2xl font-bold">
          {mode === "setup" ? "Add an authenticator app" : "Enter your code"}
        </h1>
        <p className="text-sm text-muted">
          {mode === "setup"
            ? "The admin console needs one, so a stolen password alone cannot open it."
            : "Open your authenticator app and enter the code for Trybe."}
        </p>
      </header>

      {problem && <Alert>{problem}</Alert>}

      <Card className="space-y-3 p-4">
        {mode === "challenge" ? (
          codeForm
        ) : scan ? (
          <>
            <p className="text-sm">Scan this code with the app.</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URL QR code */}
            <img
              src={scan.qr}
              alt="QR code for your authenticator app"
              width={220}
              height={220}
              className="rounded-lg bg-white"
            />
            <p className="text-xs text-muted">
              Can&apos;t scan? Enter this key instead:{" "}
              <code className="break-all">{scan.secret}</code>
            </p>
            {codeForm}
          </>
        ) : (
          <>
            <p className="text-sm">
              You need an authenticator app on your phone, such as Google
              Authenticator or 1Password. A Trybe operator must open a setup
              window for you first.
            </p>
            <Button loading={busy} onClick={start}>
              Set up authenticator app
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}
