"use client";

import { MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type { Schemas } from "@/lib/api/client";
import { subscribeLive } from "@/lib/live-events";
import { notificationHref } from "@/lib/notifications/links";

const SHOWN_MS = 8_000;

// Says that someone wrote, on every attendee page except the chat it is about. Muted
// messages send no notification, so they stay quiet here too.
export function MessageAlert() {
  const [alert, setAlert] = useState<{ text: string; href: string }>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const stop = subscribeLive({
      message: (data) => {
        let n: Schemas["Notification"];
        try {
          n = JSON.parse(data);
        } catch {
          return;
        }
        if (n.kind !== "message" || n.read || !n.subject_id) return;
        // The chat may be open from the general inbox or from an event's.
        if (window.location.pathname.endsWith(`/${n.subject_id}`)) return;
        setAlert({
          text: n.text || "You have a new message",
          href: notificationHref(n, new Map(), "attendee"),
        });
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setAlert(undefined), SHOWN_MS);
      },
    });
    return () => {
      stop();
      clearTimeout(timer.current);
    };
  }, []);

  return (
    <div
      role="status"
      className="fixed inset-x-3 top-3 z-50 sm:left-auto sm:w-80"
    >
      {alert && (
        <div className="flex items-center rounded-xl border border-line bg-surface shadow-lg">
          <Link
            href={alert.href}
            onClick={() => setAlert(undefined)}
            className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-4 text-sm font-semibold"
          >
            <MessageCircle size={18} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{alert.text}</span>
          </Link>
          <button
            type="button"
            aria-label="Dismiss"
            className="inline-flex size-11 shrink-0 items-center justify-center text-muted hover:text-ink"
            onClick={() => setAlert(undefined)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
