"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { Alert, Button, Card, Input } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import { passCode, shouldSend } from "@/lib/check-in";
import { createQrReader, hasCamera } from "@/lib/qr-reader";

export type Outcome = { tone: "success" | "danger"; text: string };

export function checkInOutcome(result: Schemas["CheckInResult"]): Outcome {
  return result.result === "checked_in"
    ? { tone: "success", text: `${result.attendee_name} is checked in.` }
    : {
        tone: "danger",
        text: `${result.attendee_name} already checked in today at ${new Date(result.checked_in_at).toLocaleTimeString()}.`,
      };
}

// What to tell someone when the camera does not start, by the browser's reason.
export function cameraFailure(
  error: unknown,
  pageAllowsCamera = pageMayUseCamera(),
) {
  if (!pageAllowsCamera)
    return "This page was opened before the camera was allowed here. Reload the page, then try again.";
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Camera access is blocked for this site. Click the camera icon in the address bar, allow it, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No camera was found on this device. Use a handheld scanner or type the code below.";
  if (name === "NotReadableError")
    return "The camera is in use by another app. Close it, then try again.";
  return "The camera could not start. Use a handheld scanner or type the code below.";
}

function pageMayUseCamera() {
  const policy =
    (
      document as Document & {
        permissionsPolicy?: { allowsFeature(feature: string): boolean };
        featurePolicy?: { allowsFeature(feature: string): boolean };
      }
    ).permissionsPolicy ??
    (
      document as Document & {
        featurePolicy?: { allowsFeature(feature: string): boolean };
      }
    ).featurePolicy;
  return policy ? policy.allowsFeature("camera") : true;
}

// PassScanner reads entry passes with the camera, a handheld scanner or typing. The
// organizer's desk and the helper's page share it.
export function PassScanner({
  heading,
  checkIn,
  busy,
  outcome,
}: {
  heading: ReactNode;
  // Resolves true once Trybe answered, false when it could not be reached. Keep it
  // stable: a new function restarts the camera.
  checkIn: (code: string) => Promise<boolean>;
  busy: boolean;
  outcome: Outcome | null;
}) {
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState("");
  // Any device with a camera can scan; the handheld-scanner field works everywhere.
  const canScan = useSyncExternalStore(
    () => () => {},
    hasCamera,
    () => false,
  );
  const video = useRef<HTMLVideoElement>(null);

  // Camera scanning: read a frame a few times a second until a code is found.
  useEffect(() => {
    if (!camera) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let last = "";
    let lastAt = 0;
    let retry = false;
    let sending = false;
    let stopped = false;
    (async () => {
      try {
        const read = await createQrReader();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (stopped || !video.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
        timer = setInterval(async () => {
          if (!video.current || sending) return;
          const found = await read(video.current).catch(() => null);
          // A pass held in front of the camera is sent once. The same pass is sent
          // again only if Trybe could not be reached, after a pause; otherwise a
          // second read would replace "is checked in" with "already checked in".
          if (!sending && shouldSend(found, last, retry, Date.now() - lastAt)) {
            last = found!;
            lastAt = Date.now();
            sending = true;
            retry = !(await checkIn(passCode(found!)));
            sending = false;
          }
        }, 300);
      } catch (error) {
        setCameraError(cameraFailure(error));
        setCamera(false);
      }
    })();
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [camera, checkIn]);

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">{heading}</div>
        {canScan && (
          <Button
            variant="secondary"
            onClick={() => {
              setCameraError("");
              setCamera((on) => !on);
            }}
          >
            {camera ? "Stop camera" : "Scan with camera"}
          </Button>
        )}
      </div>
      {camera && (
        <video
          ref={video}
          className="w-full max-w-sm rounded-lg"
          muted
          playsInline
        />
      )}
      {cameraError && <Alert>{cameraError}</Alert>}
      <p className="text-sm text-muted">
        Using a handheld barcode scanner? Keep the cursor in this box: each scan
        types the pass code and checks the person in.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const value = passCode(code);
          if (!value) return;
          setCode("");
          void checkIn(value);
        }}
      >
        <Input
          aria-label="Pass code"
          placeholder="Scan with a handheld scanner, or type the pass code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="off"
          autoFocus
        />
        <Button type="submit" className="shrink-0" disabled={busy}>
          Check in
        </Button>
      </form>
      <div aria-live="polite">
        {outcome && <Alert tone={outcome.tone}>{outcome.text}</Alert>}
      </div>
    </Card>
  );
}
