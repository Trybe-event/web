"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { api } from "@/lib/api/client";
import { subscribeLive } from "@/lib/live-events";
import { badgeCount, unreadMessages } from "@/lib/messaging/inbox";

import { INBOX_UPDATED_EVENT } from "./use-inbox-live";

/**
 * Inbox link with the message unread count from GET /me/unread. It lives in
 * the attendee nav; the inbox page owns the notification stream and fires
 * `trybe:inbox` after each refresh, and the shared notification stream pushes new
 * messages everywhere else. Nothing polls.
 */
export function InboxBadge() {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const { data } = await api.GET("/me/unread");
      if (active && data) setUnread(unreadMessages(data));
    };
    void refresh();
    window.addEventListener(INBOX_UPDATED_EVENT, refresh);
    // A pushed message notification, or a reopened stream, refreshes the count.
    const unsubscribe = subscribeLive({
      message: (data) => {
        try {
          const n = JSON.parse(data) as { kind?: string };
          if (n.kind === "message") void refresh();
        } catch {}
      },
      resync: () => void refresh(),
    });
    return () => {
      active = false;
      window.removeEventListener(INBOX_UPDATED_EVENT, refresh);
      unsubscribe();
    };
  }, []);

  const count = badgeCount(unread);
  return (
    <Link
      href="/attendee/inbox"
      className="text-sm font-medium text-muted hover:text-ink"
    >
      Inbox
      {count && (
        <span
          aria-label={`${unread} unread messages`}
          className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-lime px-1.5 py-0.5 text-xs font-bold text-lime-ink"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
