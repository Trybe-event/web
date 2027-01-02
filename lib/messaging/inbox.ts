// Pure rules for the inbox (web#18). JSX-free so node --test can enforce them.
// The inbox only ever renders conversations the API returned — it never derives
// one from a profile or request — and a live "chat" event only tells it to
// refetch, so the client never invents an unread total.

import type { components } from "@/lib/api/schema";

export type Conversation = components["schemas"]["Conversation"];

/**
 * Unread messages in the chats the viewer can still read: an ended connection's
 * can't be opened, so counting them would leave a badge nobody can clear.
 */
export function unreadMessages(items: readonly Conversation[]): number {
  return items.reduce((sum, c) => sum + (c.can_send ? c.unread : 0), 0);
}

/** A badge number, or null when there is nothing to announce. */
export function badgeCount(unread: number): string | null {
  if (unread <= 0) return null;
  return unread > 99 ? "99+" : String(unread);
}

/**
 * Newest conversation first, by the timestamp of its last message. A
 * conversation with no messages yet sorts after ones with history, and the id
 * keeps the order stable when two messages share a timestamp.
 */
export function byLatestMessage(a: Conversation, b: Conversation): number {
  const aTime = a.last_message?.created_at;
  const bTime = b.last_message?.created_at;
  if (aTime && bTime && aTime !== bTime) return bTime.localeCompare(aTime);
  if (aTime && !bTime) return -1;
  if (!aTime && bTime) return 1;
  return a.id.localeCompare(b.id);
}

/**
 * The chats the list shows. A connection isn't one until either person writes. An ended chat
 * stays; the API no longer sends its messages, and leaves out the ones that had none.
 */
export function startedChats(items: readonly Conversation[]): Conversation[] {
  return items.filter((c) => c.last_message || !c.can_send);
}

/** Sorted copy; the API list is left untouched. */
export function orderedConversations(
  items: readonly Conversation[],
): Conversation[] {
  return [...items].sort(byLatestMessage);
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/**
 * "14:05" for today, "Yesterday" for yesterday, a short date for anything
 * older. `now` is passed in so the label is testable and both cards in one
 * render agree on what "today" means.
 */
export function conversationTimeLabel(iso: string, now: Date): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  if (sameDay(at, now)) {
    return at.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(at, yesterday)) return "Yesterday";
  return at.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** The machine-readable timestamp for <time>; null when there is no message. */
export function conversationTimestamp(
  conversation: Conversation,
): string | null {
  return conversation.last_message?.created_at ?? null;
}
