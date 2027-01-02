"use client";

import Link from "next/link";

import { useChats } from "@/lib/messaging/chats";
import { badgeCount, unreadMessages } from "@/lib/messaging/inbox";

/** Inbox link with the number of unread messages. */
export function InboxBadge() {
  const unread = unreadMessages(useChats().items ?? []);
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
