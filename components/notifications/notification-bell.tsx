"use client";

import { Bell } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { api } from "@/lib/api/client";
import { subscribeLive } from "@/lib/live-events";
import { bellLabel, type Workspace } from "@/lib/notifications/links";
import { refresher } from "@/lib/refresher";

import { NotificationCenter } from "./notification-center";
import { NOTIFICATIONS_EVENT } from "./use-notification-stream";

const GAP_MS = 3_000;

/**
 * The header bell with the unread count. The count is fetched once, then again only
 * when the server pushes an event (or the shared stream reopens after a gap), and when
 * the panel reports a change, such as marking read. Nothing polls.
 */
export function NotificationBell({
  workspace,
  className = "attendee-icon-link",
}: {
  workspace: Workspace;
  className?: string;
}) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    // A failed load keeps the last count.
    const { refresh, stop } = refresher(async (signal) => {
      const { data } = await api.GET("/notifications", {
        signal,
        params: { query: { limit: 1 } },
      });
      if (active && data) setUnread(data.unread);
      return Boolean(data);
    }, GAP_MS);
    const fromPanel = (event: Event) => {
      const detail = (event as CustomEvent<{ unread: number }>).detail;
      if (detail && typeof detail.unread === "number") setUnread(detail.unread);
    };
    window.addEventListener(NOTIFICATIONS_EVENT, fromPanel);
    refresh();
    const unsubscribe = subscribeLive({
      message: () => refresh(),
      // Reading a chat also reads its notification.
      chat: () => refresh(),
      resync: () => refresh(),
    });
    return () => {
      active = false;
      stop();
      window.removeEventListener(NOTIFICATIONS_EVENT, fromPanel);
      unsubscribe();
    };
  }, []);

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
          <NotificationCenter workspace={workspace} onNavigate={close} />
        )}
      </div>
    </>
  );
}
