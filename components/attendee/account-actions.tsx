"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { SignedInDevices } from "@/components/auth/signed-in-devices";
import { SignOut } from "@/components/auth/sign-out";
import { Alert, Button, Card, Dialog, Field, Input } from "@/components/ui";
import { api, errorMessage } from "@/lib/api/client";

const PHRASE = "DELETE MY ACCOUNT";

// AccountActions is the account screen: signing out up top, and deleting the account
// kept quiet at the bottom behind three deliberate steps (what you lose, typing the
// phrase, a final acknowledgement), so nobody deletes their account by accident.
export function AccountActions() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"intro" | "confirmation" | "review">(
    "intro",
  );
  const [phrase, setPhrase] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const inProgress = useRef(false);
  const phraseMatches = phrase === PHRASE;

  function start() {
    setStep("intro");
    setPhrase("");
    setAcknowledged(false);
    setFailure(null);
    setOpen(true);
  }

  async function confirm() {
    if (
      inProgress.current ||
      step !== "review" ||
      !phraseMatches ||
      !acknowledged
    )
      return;
    inProgress.current = true;
    setIsDeleting(true);
    setFailure(null);
    try {
      const { error, response } = await api.DELETE("/me", {
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        setFailure(errorMessage(error));
        return;
      }
      setOpen(false);
      router.replace("/attendee/sign-in");
    } catch {
      setFailure("We couldn't confirm account deletion. Try again.");
    } finally {
      inProgress.current = false;
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <header className="attendee-page-heading">
        <Link
          href="/attendee/profile"
          className="inline-flex items-center gap-1 py-[5px] text-sm text-muted"
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Profile
        </Link>
        <h1>Account</h1>
      </header>

      <Card className="flex items-center justify-between gap-3 p-4">
        <div>
          <p className="font-semibold">Sign out</p>
          <p className="text-sm text-muted">On this device</p>
        </div>
        <SignOut />
      </Card>

      <Card className="space-y-3 p-4">
        <div>
          <p className="font-semibold">Signed-in devices</p>
          <p className="text-sm text-muted">
            Signing out others keeps only this device.
          </p>
        </div>
        <SignedInDevices />
      </Card>

      <div className="border-t border-line pt-4">
        <button
          type="button"
          className="py-[5px] text-sm text-danger"
          disabled={isDeleting}
          onClick={start}
        >
          Delete account
        </button>
        <p className="text-xs text-muted">
          Permanently removes your profile and your access to Trybe.
        </p>
      </div>

      {open && (
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title={
            step === "intro"
              ? "Delete your account?"
              : step === "confirmation"
                ? "Confirm account deletion"
                : "Final review"
          }
          description="This can't be undone. Your connections may already have copied or seen your details."
          actions={
            <>
              <Button
                variant="secondary"
                disabled={isDeleting}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              {step === "intro" && (
                <Button
                  variant="secondary"
                  onClick={() => setStep("confirmation")}
                >
                  Continue
                </Button>
              )}
              {step === "confirmation" && (
                <Button
                  disabled={!phraseMatches}
                  onClick={() => setStep("review")}
                >
                  Review deletion
                </Button>
              )}
              {step === "review" && (
                <>
                  <Button
                    variant="secondary"
                    disabled={isDeleting}
                    onClick={() => {
                      setAcknowledged(false);
                      setStep("confirmation");
                    }}
                  >
                    Go back
                  </Button>
                  <Button
                    variant="danger"
                    loading={isDeleting}
                    disabled={!phraseMatches || !acknowledged || isDeleting}
                    onClick={confirm}
                  >
                    Permanently delete my account
                  </Button>
                </>
              )}
            </>
          }
        >
          {step === "intro" && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Your profile, photo and privacy settings are removed.</li>
              <li>
                Your answers to registration questions and the questions you
                asked at events are removed.
              </li>
              <li>
                You can no longer sign in, so you lose your connections,
                messages and events.
              </li>
            </ul>
          )}
          {step === "confirmation" && (
            <Field
              label={`Type ${PHRASE} to continue`}
              hint="Type the phrase exactly as shown. Nothing is deleted at this step."
            >
              {(inputProps) => (
                <Input
                  {...inputProps}
                  value={phrase}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setPhrase(event.target.value)}
                />
              )}
            </Field>
          )}
          {step === "review" && (
            <div className="flex flex-col gap-4">
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0"
                  checked={acknowledged}
                  disabled={isDeleting}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                />
                I understand that this permanently deletes my account.
              </label>
              {failure && <Alert>{failure}</Alert>}
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
