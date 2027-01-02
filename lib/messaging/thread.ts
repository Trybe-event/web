// Pure rules for one conversation thread (web#19). JSX-free so node --test can
// enforce them: history pages merge without gaps or duplicates, day separators
// follow the browser's timezone, and the composer only enables when the API
// says messaging is allowed.

import type { components } from "@/lib/api/schema";

export type Message = components["schemas"]["Message"];
export type Conversation = components["schemas"]["Conversation"];
export type MessagePage = {
  items: Message[];
  next_cursor?: string | null;
};

export const MAX_MESSAGE_LENGTH = 4000;

/**
 * A message split into plain text and web links. Punctuation that ends a sentence stays
 * text, and so does a closing bracket the link didn't open. `carded` is the link a card
 * already shows: it is left out where the text begins or ends with it.
 */
export function withLinks(
  body: string,
  carded?: string,
): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = [];
  let from = 0;
  for (const found of body.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"]+/gi)) {
    let text = found[0];
    for (let before = ""; before !== text;) {
      before = text;
      text = text.replace(/[.,!?:;'*_~’”…]+$/, "");
      for (const [open, close] of [
        ["(", ")"],
        ["[", "]"],
        ["{", "}"],
      ] as const)
        if (
          text.endsWith(close) &&
          text.split(open).length < text.split(close).length
        )
          text = text.slice(0, -1);
    }
    const href = /^www\./i.test(text) ? `https://${text}` : text;
    if (!URL.canParse(href) || !new URL(href).hostname.includes(".")) continue;
    if (found.index > from) parts.push({ text: body.slice(from, found.index) });
    parts.push({ text, href });
    from = found.index + text.length;
  }
  if (from < body.length) parts.push({ text: body.slice(from) });
  return carded ? withoutCarded(parts, carded) : parts;
}

// Takes the carded link off both ends, with any copies of it. Mid-sentence it stays.
function withoutCarded(
  parts: { text: string; href?: string }[],
  carded: string,
): typeof parts {
  const goes = (part: { text: string; href?: string }) =>
    part.href ? part.href === carded : /^[\s.,!?]*$/.test(part.text);
  const isCarded = (part: { href?: string }) => part.href === carded;
  let start = parts.findIndex((part) => !goes(part));
  if (start === -1) return parts.some(isCarded) ? [] : parts;
  let end = parts.findLastIndex((part) => !goes(part)) + 1;
  // Punctuation goes only along with the link.
  if (!parts.slice(0, start).some(isCarded)) start = 0;
  if (!parts.slice(end).some(isCarded)) end = parts.length;
  const kept = parts.slice(start, end);
  if (start > 0) kept[0] = { ...kept[0]!, text: kept[0]!.text.trimStart() };
  const last = kept.length - 1;
  if (end < parts.length)
    kept[last] = { ...kept[last]!, text: kept[last]!.text.trimEnd() };
  return kept;
}

/** Oldest first, matching how a chat reads. Ids break timestamp ties. */
export function byOldestFirst(left: Message, right: Message): number {
  const byTime = left.created_at.localeCompare(right.created_at);
  return byTime !== 0 ? byTime : left.id.localeCompare(right.id);
}

/**
 * Fold a page of messages into the ones already held. Ids are the identity: a
 * message that arrives twice (the answer to a send plus a reload overlapping it) appears once, and the newly fetched copy wins
 * because the server is the source of truth.
 */
export function mergeMessages(
  held: readonly Message[],
  incoming: readonly Message[],
): Message[] {
  const byId = new Map(held.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort(byOldestFirst);
}

/**
 * Everything newer than the last reload: reads back from the newest page until it meets a
 * message an earlier reload returned, so a long gap leaves no hole. A message the viewer
 * just sent doesn't count: older ones may be missing behind it. With nothing confirmed,
 * one page is enough. Returns null when a page can't be read.
 */
export async function messagesSince(
  confirmed: readonly Message[],
  page: (cursor?: string) => Promise<MessagePage | null>,
): Promise<{ items: Message[]; cursor: string | null } | null> {
  const ids = new Set(confirmed.map((message) => message.id));
  const items: Message[] = [];
  let cursor: string | null = null;
  do {
    const next = await page(cursor ?? undefined);
    if (!next) return null;
    items.push(...next.items);
    cursor = olderPageCursor(next);
    if (next.items.some((message) => ids.has(message.id))) break;
  } while (ids.size > 0 && cursor);
  return { items, cursor };
}

/** The cursor for the next older page, or null when history is exhausted. */
export function olderPageCursor(page: MessagePage | null | undefined) {
  return page?.next_cursor ?? null;
}

/**
 * A one-to-one thread has exactly one other participant, so anything not sent
 * by them was sent by the viewer. This avoids a second call for the viewer's
 * attendee id.
 */
export function isOwnMessage(
  message: Message,
  otherAttendeeId: string,
): boolean {
  return message.sender_id !== otherAttendeeId;
}

const sameLocalDay = (left: Date, right: Date) =>
  left.getFullYear() === right.getFullYear() &&
  left.getMonth() === right.getMonth() &&
  left.getDate() === right.getDate();

/** Local calendar day key; null for a timestamp the client can't parse. */
export function dayKey(iso: string): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return `${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`;
}

/** "Today", "Yesterday", or a short date in the viewer's own timezone. */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  if (sameLocalDay(at, now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameLocalDay(at, yesterday)) return "Yesterday";
  return at.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

export type DayGroup = { key: string; label: string; messages: Message[] };

/**
 * Split an ascending thread into day sections. Consecutive messages on the
 * same local day share one separator; an unparseable timestamp is skipped
 * rather than starting a section labelled "Invalid Date".
 */
export function groupMessagesByDay(
  messages: readonly Message[],
  now: Date = new Date(),
): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const message of messages) {
    const key = dayKey(message.created_at);
    if (!key) continue;
    const last = groups.at(-1);
    if (last && last.key === key) {
      last.messages.push(message);
      continue;
    }
    groups.push({
      key,
      label: dayLabel(message.created_at, now),
      messages: [message],
    });
  }
  return groups;
}

/** "14:05" in the viewer's timezone; empty for an unparseable timestamp. */
export function messageTimeLabel(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export type ComposerState = {
  /** The API says messaging isn't allowed, so the control is unusable. */
  locked: boolean;
  canSubmit: boolean;
  /** Why it is locked or why the text can't be sent. Null when neither. */
  reason: string | null;
  length: number;
};

/**
 * Composer rules. A block or a closed connection locks the control and always
 * wins over a text-length message, so the reason shown is the real one.
 * Whitespace is not a message, and the API's 4000-character limit is enforced
 * here as well as there.
 */
export function composerState({
  canSend,
  blocked,
  sending,
  body,
}: {
  canSend: boolean;
  blocked: boolean;
  sending: boolean;
  body: string;
}): ComposerState {
  const text = body.trim();
  const length = text.length;
  if (blocked)
    return {
      locked: true,
      canSubmit: false,
      reason: "You blocked this person, so you can't message each other.",
      length,
    };
  if (!canSend)
    return {
      locked: true,
      canSubmit: false,
      reason: "This connection has ended, so you can't send new messages.",
      length,
    };
  if (length > MAX_MESSAGE_LENGTH)
    return {
      locked: false,
      canSubmit: false,
      reason: "Messages can be up to 4,000 characters.",
      length,
    };
  return {
    locked: false,
    canSubmit: length > 0 && !sending,
    reason: null,
    length,
  };
}

/** The newest message the other person sent, or null when there is none. */
export function newestIncomingAt(
  messages: readonly Message[],
  otherAttendeeId: string,
): string | null {
  let newest: string | null = null;
  for (const message of messages) {
    if (message.sender_id !== otherAttendeeId) continue;
    if (!newest || message.created_at > newest) newest = message.created_at;
  }
  return newest;
}

/**
 * Read receipts are per conversation in the contract (POST .../read), so the
 * thread only calls it when a message from the other person is newer than the
 * last time it marked the thread read. Own messages never trigger it.
 */
export function shouldMarkRead(
  messages: readonly Message[],
  otherAttendeeId: string,
  lastMarkedAt: string | null,
): boolean {
  const newest = newestIncomingAt(messages, otherAttendeeId);
  if (!newest) return false;
  return lastMarkedAt === null || newest > lastMarkedAt;
}

export type ReactionEmoji = components["schemas"]["ReactionEmoji"];

// Shown first, then behind the plus. Together they are the contract's list.
export const QUICK_EMOJIS: ReactionEmoji[] = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🙏",
];
export const MORE_EMOJIS: ReactionEmoji[] = [
  ...(["👏", "🔥", "🎉", "💯", "🙌", "💪", "🤝", "👋"] as const),
  ...(["👌", "✅", "👀", "🤔", "😊", "😍", "😎", "🤣"] as const),
  ...(["😅", "🥳", "😭", "😡", "👎", "💡", "🚀", "☕"] as const),
];

/** What to show under a message, and how to say it. Null without reactions. */
export function reactionSummary(
  reactions: Message["reactions"],
  other: { attendee_id: string; full_name: string },
): { shown: string; label: string } | null {
  if (reactions.length === 0) return null;
  const emojis = [...new Set(reactions.map((r) => r.emoji))];
  const people = reactions.map(
    (r) =>
      `${r.emoji} from ${r.attendee_id === other.attendee_id ? other.full_name : "you"}`,
  );
  return {
    shown:
      emojis.join("") +
      (reactions.length > emojis.length ? ` ${reactions.length}` : ""),
    label: `Reactions: ${people.join(", ")}`,
  };
}

/** The viewer's reaction, if any. */
export const ownReaction = (message: Message, otherId: string) =>
  message.reactions.find((r) => r.attendee_id !== otherId)?.emoji;

/** The message with the viewer's own reaction set, or taken away. */
export function withReaction(
  message: Message,
  viewerId: string,
  otherId: string,
  emoji: string | undefined,
): Message {
  const theirs = message.reactions.filter((r) => r.attendee_id === otherId);
  return {
    ...message,
    reactions: emoji ? [...theirs, { attendee_id: viewerId, emoji }] : theirs,
  };
}

const START_PX = 10;
const REPLY_PX = 56;
const MAX_PX = 76;

/**
 * Where a finger has taken a message. Sliding right far enough answers it; a mostly
 * vertical move is scrolling.
 */
export function swipeStep(dx: number, dy: number, swiping: boolean) {
  const across = Math.abs(dx);
  const started = swiping || (across > START_PX && across > Math.abs(dy) * 1.5);
  if (!started)
    return {
      swiping: false,
      cancelled: Math.abs(dy) > START_PX,
      offset: 0,
      reply: false,
    };
  return {
    swiping: true,
    cancelled: false,
    offset: Math.min(Math.max(dx, 0), MAX_PX),
    reply: dx >= REPLY_PX,
  };
}
