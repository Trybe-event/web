"use client";

import {
  Ban,
  ChevronLeft,
  EllipsisVertical,
  Flag,
  SendHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { BlockDialog } from "@/components/safety/block-dialog";
import {
  ReportDialog,
  type ReportTarget,
} from "@/components/safety/report-dialog";
import {
  Alert,
  Avatar,
  Button,
  ButtonLink,
  Dialog,
  EmptyState,
  Skeleton,
} from "@/components/ui";
import { api, errorMessage } from "@/lib/api/client";
import { subscribeLive } from "@/lib/live-events";
import { reloadChats, useChats } from "@/lib/messaging/chats";
import { setDraft, useDraft } from "@/lib/messaging/drafts";
import {
  MAX_MESSAGE_LENGTH,
  composerState,
  groupMessagesByDay,
  isOwnMessage,
  mergeMessages,
  messagesSince,
  newestIncomingAt,
  olderPageCursor,
  ownReaction,
  shouldMarkRead,
  withReaction,
  type Conversation,
  type Message,
  type ReactionEmoji,
} from "@/lib/messaging/thread";
import { refresher } from "@/lib/refresher";

import { MessageMenu } from "./message-menu";
import { MessageRow } from "./message-row";

const PAGE_SIZE = 25;
// With a message arriving and being read all the time, this keeps one open chat under the
// API's limit of 120 requests a minute.
const GAP_MS = 2_000;
// The stream reopens by itself every few minutes; only a longer gap is worth saying.
const OFFLINE_AFTER_MS = 10_000;

function watchVisibility(changed: () => void) {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}

// The thread renders only what the API returned, and reloads it when the live stream
// says a chat changed. After a block or disconnect the API refuses the messages: what is
// already on screen stays, and the message box says why it is off.
export function ConversationThread({
  conversationId,
  backHref = "/attendee/inbox",
}: {
  conversationId: string;
  // The inbox this thread was opened from: the general one or an event's.
  backHref?: string;
}) {
  const { items: chats, loadedAt, failure: chatsFailure } = useChats();
  const [openedAt] = useState(() => new Date());
  const found = chats?.find((c) => c.id === conversationId);
  // A block takes the chat out of the list, so keep the person already shown.
  const [conversation, setConversation] = useState<Conversation>();
  if (found && found !== conversation) setConversation(found);
  // The API refused this chat's messages or a new one: it ended.
  const [refused, setRefused] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadFailure, setLoadFailure] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reporting, setReporting] = useState<ReportTarget>();
  // The other person is part of the key: on a shared browser each of the two keeps their own.
  const draftKey = `${conversationId}:${conversation?.other.attendee_id ?? ""}`;
  const body = useDraft(draftKey);
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<Message>();
  const [options, setOptions] = useState<{ id: string; bubble: HTMLElement }>();
  const box = useRef<HTMLTextAreaElement>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const visible = useSyncExternalStore(
    watchVisibility,
    () => document.visibilityState === "visible",
    () => false,
  );

  const lastMarkedAt = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const followedHeight = useRef(0);
  // What earlier reloads returned, which a message sent from here is not part of.
  const confirmed = useRef<Message[]>([]);
  const retry = useRef<() => void>(undefined);

  const reload = useCallback(
    async (signal: AbortSignal) => {
      let status: number | undefined;
      let error: unknown;
      const newer = await messagesSince(confirmed.current, async (cursor) => {
        const result = await api.GET(
          "/conversations/{conversationId}/messages",
          {
            signal,
            params: {
              path: { conversationId },
              // Reads what is on screen again, so a reaction to an older message shows too.
              // shortcut: live only for the newest 100, the most the API returns at once;
              // older ones update when the chat is opened again.
              query: {
                cursor,
                limit: Math.min(
                  100,
                  Math.max(PAGE_SIZE, confirmed.current.length),
                ),
              },
            },
          },
        );
        status = result.response.status;
        error = result.error;
        return result.data ?? null;
      }).catch(() => null);
      const ended = status === 403;
      if (newer) {
        if (confirmed.current.length === 0) setOlderCursor(newer.cursor);
        confirmed.current = mergeMessages(confirmed.current, newer.items);
        setMessages((current) => mergeMessages(current, newer.items));
      }
      if (newer || ended) setRefused(ended);
      setLoadFailure(
        newer || ended
          ? null
          : errorMessage(
              error,
              "We couldn't load this chat. Check your connection and try again.",
            ),
      );
      return Boolean(newer) || ended;
    },
    [conversationId],
  );

  useEffect(() => {
    let late: ReturnType<typeof setTimeout>;
    const { refresh, stop } = refresher(reload, GAP_MS);
    retry.current = () => refresh(true);
    const unsubscribe = subscribeLive({
      chat: () => refresh(),
      connected: (open) => {
        clearTimeout(late);
        if (open) {
          setOffline(false);
          refresh();
        } else late = setTimeout(() => setOffline(true), OFFLINE_AFTER_MS);
      },
    });
    refresh();
    return () => {
      clearTimeout(late);
      stop();
      unsubscribe();
    };
  }, [reload]);

  // The shared list may be older than this chat, so ask once more before saying it's gone.
  const listed = Boolean(found);
  const stale = Boolean(loadedAt && loadedAt < openedAt);
  useEffect(() => {
    if (!listed && stale) reloadChats();
  }, [listed, stale]);

  // Reading is per conversation in the contract: mark it read when an incoming message is
  // newer than the last time we did and someone is looking, never for our own.
  const otherId = conversation?.other.attendee_id;
  const canSend = Boolean(found?.can_send) && !refused;
  useEffect(() => {
    if (!otherId || !canSend || !visible) return;
    if (!shouldMarkRead(messages, otherId, lastMarkedAt.current)) return;
    lastMarkedAt.current = newestIncomingAt(messages, otherId);
    api
      .POST("/conversations/{conversationId}/read", {
        params: { path: { conversationId } },
      })
      .then(({ response }) => response.ok)
      .catch(() => false)
      .then((ok) => {
        if (!ok) lastMarkedAt.current = null;
      });
  }, [messages, otherId, canSend, visible, conversationId]);

  // Keep the newest message in view while the reader is at the bottom, also when the
  // phone keyboard or a longer draft makes the list shorter.
  const newestId = messages.at(-1)?.id;
  const shown = Boolean(conversation);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const follow = () => {
      if (stickToBottom.current) list.scrollTop = list.scrollHeight;
      followedHeight.current = list.scrollHeight;
    };
    follow();
    const resized = new ResizeObserver(follow);
    resized.observe(list);
    // The messages too: a link's card or a reaction makes one taller after it arrived.
    if (list.firstElementChild) resized.observe(list.firstElementChild);
    return () => resized.disconnect();
  }, [newestId, shown]);

  async function loadOlder() {
    if (!olderCursor) return;
    const list = listRef.current;
    const previousHeight = list?.scrollHeight ?? 0;
    const previousTop = list?.scrollTop ?? 0;
    setLoadingOlder(true);
    const result = await api
      .GET("/conversations/{conversationId}/messages", {
        params: {
          path: { conversationId },
          query: { cursor: olderCursor, limit: PAGE_SIZE },
        },
      })
      .catch(() => undefined);
    setLoadingOlder(false);
    const page = result?.data;
    if (!page) {
      setFailure(
        errorMessage(result?.error, "Earlier messages couldn't load."),
      );
      return;
    }
    stickToBottom.current = false;
    confirmed.current = mergeMessages(confirmed.current, page.items);
    setMessages((current) => mergeMessages(current, page.items));
    setOlderCursor(olderPageCursor(page));
    requestAnimationFrame(() => {
      if (list)
        list.scrollTop = list.scrollHeight - previousHeight + previousTop;
    });
  }

  const state = composerState({ canSend, blocked, sending, body });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state.canSubmit) return;
    const text = body.trim();
    const quoted = replyTo;
    setDraft(draftKey, () => "");
    setReplyTo(undefined);
    setSending(true);
    setFailure(null);
    stickToBottom.current = true;
    const result = await api
      .POST("/conversations/{conversationId}/messages", {
        params: { path: { conversationId } },
        body: { body: text, reply_to_id: quoted?.id },
      })
      .catch(() => undefined);
    setSending(false);
    const sent = result?.data;
    if (sent) {
      // The live stream may have brought a newer copy already, with its card.
      setMessages((current) => mergeMessages([sent], current));
      return;
    }
    // Nothing typed is lost: the text goes back in front of anything written since.
    setDraft(draftKey, (now) => (now ? `${text}\n${now}` : text));
    setReplyTo((now) => now ?? quoted);
    if (result?.response.status === 403) setRefused(true);
    else
      setFailure(
        errorMessage(result?.error, "Your message wasn't sent. Try again."),
      );
  }

  function startReply(message: Message) {
    setReplyTo(message);
    box.current?.focus();
  }

  function jumpTo(id: string) {
    stickToBottom.current = false;
    const row = listRef.current?.querySelector<HTMLElement>(
      `[data-message="${id}"]`,
    );
    row?.scrollIntoView({ block: "center" });
    row?.animate(
      [{ backgroundColor: "var(--lime)" }, { backgroundColor: "transparent" }],
      { duration: 1200 },
    );
  }

  // Shows at once; the live stream then brings what the API stored.
  async function react(message: Message, emoji: ReactionEmoji | undefined) {
    if (!otherId) return;
    const update = (change: (m: Message) => Message) =>
      setMessages((current) =>
        current.map((m) => (m.id === message.id ? change(m) : m)),
      );
    const before = ownReaction(message, otherId);
    update((m) => withReaction(m, "viewer", otherId, emoji));
    setFailure(null);
    const params = { path: { conversationId, messageId: message.id } };
    const path =
      "/conversations/{conversationId}/messages/{messageId}/reaction" as const;
    const result = await (
      emoji
        ? api.PUT(path, { params, body: { emoji } })
        : api.DELETE(path, { params })
    ).catch(() => undefined);
    if (result?.response.ok) return;
    // Unless another one was picked since.
    update((m) =>
      ownReaction(m, otherId) === emoji
        ? withReaction(m, "viewer", otherId, before)
        : m,
    );
    if (result?.response.status === 403) setRefused(true);
    else
      setFailure(
        errorMessage(result?.error, "Your reaction wasn't saved. Try again."),
      );
  }

  if (!conversation) {
    return (
      <div className="flex h-full flex-col gap-3 p-4">
        {chats && !stale ? (
          <EmptyState
            title="This chat isn't available."
            action={<ButtonLink href={backHref}>Back to chats</ButtonLink>}
          >
            <p>
              It may have ended, or it belongs to someone else&apos;s
              connections.
            </p>
          </EmptyState>
        ) : chatsFailure ? (
          <>
            <Alert>{chatsFailure}</Alert>
            <div className="flex gap-3">
              <Button
                onClick={() => {
                  reloadChats();
                  retry.current?.();
                }}
              >
                Try again
              </Button>
              <ButtonLink variant="secondary" href={backHref}>
                Back to chats
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <Skeleton className="h-12" />
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-10 w-1/2 self-end" />
            <Skeleton className="h-10 w-3/4" />
          </>
        )}
      </div>
    );
  }

  const other = conversation.other;
  const groups = groupMessagesByDay(messages);
  const chosen = options && messages.find((m) => m.id === options.id);

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-line px-2 py-2 lg:px-4">
        <Link
          href={backHref}
          aria-label="Back to chats"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-line/60 lg:hidden"
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </Link>
        <span className="shrink-0">
          <Avatar name={other.full_name} src={other.photo_url} size={40} />
        </span>
        <div className="min-w-0 flex-1">
          <h1>
            {/* Headings wrap in balance, which would undo truncate on the h1. */}
            <span className="block truncate text-base font-bold">
              {other.full_name}
            </span>
          </h1>
          <p role="status" className="truncate text-xs text-muted">
            {offline && !state.locked
              ? "Reconnecting. New messages will catch up."
              : [other.role, other.organization].filter(Boolean).join(" · ")}
          </p>
        </div>
        <button
          type="button"
          aria-label="Chat options"
          aria-haspopup="dialog"
          onClick={() => setMenuOpen(true)}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-line/60"
        >
          <EllipsisVertical size={20} aria-hidden="true" />
        </button>
      </header>

      <div
        ref={listRef}
        role="log"
        aria-label={`Chat with ${other.full_name}`}
        // Scrollable, so it has to be reachable by keyboard.
        tabIndex={0}
        onScroll={(event) => {
          const list = event.currentTarget;
          // A message just grew and follow() hasn't run: that distance isn't the reader's.
          if (list.scrollHeight !== followedHeight.current) return;
          stickToBottom.current =
            list.scrollHeight - list.scrollTop - list.clientHeight < 120;
        }}
        className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain bg-paper px-3 py-3 lg:px-4"
      >
        {/* Few messages sit at the bottom, next to the message box. */}
        <div className="mt-auto">
          {olderCursor && (
            <div className="pb-3 text-center">
              <Button
                size="sm"
                variant="ghost"
                loading={loadingOlder}
                onClick={() => void loadOlder()}
              >
                Load earlier messages
              </Button>
            </div>
          )}
          {messages.length === 0 && !state.locked && (
            <p className="py-6 text-center text-sm text-muted">
              You&apos;re connected. Say hello to {other.full_name}.
            </p>
          )}
          {groups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              <h2 className="py-3 text-center text-xs font-semibold text-muted">
                {group.label}
              </h2>
              <ol className="flex flex-col gap-1.5">
                {group.messages.map((message) => (
                  <MessageRow
                    key={message.id}
                    message={message}
                    other={other}
                    onReply={
                      state.locked ? undefined : () => startReply(message)
                    }
                    onOptions={(bubble) =>
                      setOptions({ id: message.id, bubble })
                    }
                    onJump={
                      messages.some((m) => m.id === message.reply_to?.id)
                        ? () => jumpTo(message.reply_to!.id)
                        : undefined
                    }
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>

      <div className="shrink-0 border-t border-line px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:px-4">
        {(failure || loadFailure) && (
          <div className="mb-2">
            <Alert>{failure || loadFailure}</Alert>
          </div>
        )}
        {state.reason && (
          <p
            id="composer-reason"
            role="status"
            className="py-2 text-center text-sm text-muted"
          >
            {state.reason}
            {!state.locked && ` (${state.length} / ${MAX_MESSAGE_LENGTH})`}
          </p>
        )}
        {state.locked && body && (
          <p className="pb-2 text-center text-sm wrap-anywhere whitespace-pre-wrap">
            <span className="text-muted">Not sent: </span>
            {body}
          </p>
        )}
        {!state.locked && replyTo && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border-l-4 border-lime bg-paper pl-3">
            <div className="min-w-0 flex-1 py-1.5">
              <p role="status" className="truncate text-xs font-semibold">
                Replying to{" "}
                {isOwnMessage(replyTo, other.attendee_id)
                  ? "yourself"
                  : other.full_name}
              </p>
              <p className="truncate text-sm text-muted">{replyTo.body}</p>
            </div>
            <button
              type="button"
              aria-label="Cancel reply"
              className="inline-flex size-11 shrink-0 items-center justify-center text-muted hover:text-ink"
              onClick={() => {
                setReplyTo(undefined);
                box.current?.focus();
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {!state.locked && (
          <form onSubmit={submit} className="flex items-end gap-2">
            <textarea
              ref={box}
              rows={1}
              aria-label={`Message ${other.full_name}`}
              aria-describedby={state.reason ? "composer-reason" : undefined}
              aria-invalid={state.reason ? true : undefined}
              placeholder="Message"
              enterKeyHint="send"
              value={body}
              onChange={(event) => {
                const text = event.target.value;
                setDraft(draftKey, () => text);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setReplyTo(undefined);
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-line bg-paper px-4 py-2.5 text-base text-ink placeholder:text-muted"
            />
            <button
              type="submit"
              aria-label="Send"
              aria-busy={sending || undefined}
              aria-disabled={!state.canSubmit}
              // Keeps the phone keyboard open after a tap.
              onPointerDown={(event) => event.preventDefault()}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-lime text-lime-ink aria-disabled:opacity-50"
            >
              <SendHorizontal size={18} aria-hidden="true" />
            </button>
          </form>
        )}
      </div>

      <Dialog
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={other.full_name}
        actions={
          <Button variant="secondary" onClick={() => setMenuOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          {!blocked && (
            <Button
              variant="secondary"
              className="min-h-11"
              onClick={() => {
                setMenuOpen(false);
                setBlockOpen(true);
              }}
            >
              <Ban size={16} aria-hidden="true" /> Block
            </Button>
          )}
          <Button
            variant="secondary"
            className="min-h-11"
            onClick={() => {
              setMenuOpen(false);
              setReporting({
                type: "profile",
                id: other.attendee_id,
                title: `Report ${other.full_name}?`,
              });
            }}
          >
            <Flag size={16} aria-hidden="true" /> Report
          </Button>
        </div>
      </Dialog>
      {chosen && (
        <MessageMenu
          key={chosen.id}
          message={chosen}
          bubble={options.bubble}
          otherId={other.attendee_id}
          ended={state.locked}
          onReact={(emoji) => void react(chosen, emoji)}
          onReply={() => startReply(chosen)}
          onReport={() =>
            setReporting({
              type: "message",
              id: chosen.id,
              title: "Report this message?",
            })
          }
          onClose={() => setOptions(undefined)}
        />
      )}
      <BlockDialog
        person={
          blockOpen
            ? { id: other.attendee_id, name: other.full_name }
            : undefined
        }
        onClose={() => setBlockOpen(false)}
        onBlocked={() => setBlocked(true)}
      />
      <ReportDialog
        target={reporting}
        onClose={() => setReporting(undefined)}
      />
    </div>
  );
}
