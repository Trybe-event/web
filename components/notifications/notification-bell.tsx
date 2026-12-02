"use client";

import { Bell } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { api } from "@/lib/api/client";
import {
  bellLabel,
  NOTIFICATIONS_PATH,
  type Workspace,
} from "@/lib/notifications/links";
import { streamWhileVisible } from "@/lib/visible-stream";

import { NotificationCenter } from "./notification-center";
import { NOTIFICATIONS_EVENT } from "./use-notification-stream";

// MSW answers fetch, not EventSource, so mock mode falls back to polling.
const mockMode = process.env.NEXT_PUBLIC_API_MOCKS === "1";

/**
 * The header bell with the unread count. It listens to the notification stream, so a
 * new notification shows at once without polling; each event triggers one refetch of
 * the count, which keeps the number right even if a frame is missed. On the
 * notifications page that page already holds the stream and broadcasts its count, so
 * the bell follows it instead of opening a second connection.
 */
export function NotificationBell({
  workspace,
  className = "attendee-icon-link",
}: {
  workspace: Workspace;
  className?: string;
}) {
  const pathname = usePathname();
  const href = NOTIFICATIONS_PATH[workspace];
  const onCenter = pathname.startsWith(href);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const { data } = await api.GET("/notifications", {
          params: { query: { limit: 1 } },
        });
        if (active && data) setUnread(data.unread);
      } catch {
        // Keep the last count; the next event or reconnect corrects it.
      }
    };
    const fromCenter = (event: Event) => {
      const detail = (event as CustomEvent<{ unread: number }>).detail;
      if (detail && typeof detail.unread === "number") setUnread(detail.unread);
    };
    window.addEventListener(NOTIFICATIONS_EVENT, fromCenter);
    void refresh();

    let stop: (() => void) | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;
    if (mockMode) poll = setInterval(() => void refresh(), 20_000);
    else if (!onCenter)
      stop = streamWhileVisible(
        "/api/notifications/stream",
        (source) => {
          source.onmessage = () => void refresh();
          // Every (re)open refetches the count, so nothing missed while the stream
          // was closed or dropped is lost.
          source.onopen = () => void refresh();
        },
        () => void refresh(),
      );
    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_EVENT, fromCenter);
      stop?.();
      if (poll) clearInterval(poll);
    };
  }, [onCenter]);

  // The bell opens a dropdown panel (a native popover: outside clicks and Escape close
  // it) placed under the bell. It holds the full list only while open, and closes when
  // the reader moves to another page.
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => panelRef.current?.hidePopover(), []);
  useEffect(close, [pathname, close]);

  function place() {
    const panel = panelRef.current;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!panel || !rect) return;
    const phone = window.innerWidth < 640;
    panel.style.top = `${Math.round(rect.bottom + 8)}px`;
    panel.style.right = phone
      ? "8px"
      : `${Math.max(8, Math.round(window.innerWidth - rect.right))}px`;
    panel.style.left = phone ? "8px" : "auto";
  }

  const label = bellLabel(unread);
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        popoverTarget={panelId}
        className={`${className} relative`}
        aria-label={
          label
            ? `Notifications, ${unread} unread`
            : "Notifications, none unread"
        }
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell size={18} aria-hidden="true" />
        {label && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-lime px-1 text-[11px] font-bold leading-5 text-lime-ink"
          >
            {label}
          </span>
        )}
      </button>
      <div
        ref={panelRef}
        id={panelId}
        popover="auto"
        role="dialog"
        aria-label="Notifications"
        className="notification-panel"
        onBeforeToggle={(event) => {
          if (event.newState === "open") place();
        }}
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        {open && (
          <NotificationCenter workspace={workspace} panel onNavigate={close} />
        )}
      </div>
    </>
  );
}
