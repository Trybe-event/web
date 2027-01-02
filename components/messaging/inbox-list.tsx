"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  Skeleton,
  cn,
} from "@/components/ui";
import { api, type Schemas } from "@/lib/api/client";
import {
  conversationsAt,
  scopedPaths,
  type EventScope,
} from "@/lib/event-scope";
import { reloadChats, useChats } from "@/lib/messaging/chats";
import {
  badgeCount,
  conversationTimeLabel,
  conversationTimestamp,
} from "@/lib/messaging/inbox";

// The inbox lists exactly what GET /conversations returns: the API only creates
// a conversation for an accepted connection, so nothing is derived here from a
// profile, a request or a connection list. `can_send` is false once the
// connection ends, and the row says so.
export function InboxList({
  scope,
  openId,
}: {
  scope?: EventScope;
  // The chat shown beside the list.
  openId?: string;
}) {
  const paths = scopedPaths(scope);
  const { items, loadedAt, failure: chatsFailure } = useChats();
  const eventId = scope?.eventId;
  const slug = scope?.slug;
  // Which chats belong to an event depends on where each connection was made.
  const [connections, setConnections] = useState<Schemas["Connection"][]>();
  const [connectionsFailed, setConnectionsFailed] = useState(false);

  useEffect(() => {
    if (!eventId || !items) return;
    const abort = new AbortController();
    void api
      .GET("/me/connections", { signal: abort.signal })
      .catch(() => ({ data: undefined }))
      .then(({ data }) => {
        if (abort.signal.aborted) return;
        if (data) setConnections(data.items);
        setConnectionsFailed(!data);
      });
    return () => abort.abort();
  }, [eventId, items]);

  const conversations =
    eventId && slug
      ? items &&
        connections &&
        conversationsAt(items, connections, { eventId, slug })
      : items;
  const failure =
    chatsFailure ??
    (connectionsFailed
      ? "We couldn't load this event's chats. Try again."
      : null);
  return (
    <div className="flex flex-col">
      <h1 className="px-3 py-3 font-bold lg:px-4">Chats</h1>

      {failure && (
        <div className="px-3 pb-3 lg:px-4">
          <Alert>{failure}</Alert>
          <Button className="mt-3" variant="secondary" onClick={reloadChats}>
            Reload chats
          </Button>
        </div>
      )}

      {!conversations ? (
        !failure && (
          <div className="flex flex-col gap-3 px-3 lg:px-4">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        )
      ) : conversations.length === 0 ? (
        <div className="px-3 pb-4 lg:px-4">
          <EmptyState
            title="No messages yet"
            action={
              <ButtonLink href={paths.connections}>
                Message a connection
              </ButtonLink>
            }
          >
            <p>
              When someone accepts your connection request, you can message them
              from your connections. Your chats appear here.
            </p>
          </EmptyState>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {/* One "now" per load, so every row agrees on today and yesterday. */}
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <ConversationRow
                conversation={conversation}
                now={loadedAt!}
                href={paths.conversation(conversation.id)}
                open={conversation.id === openId}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ConversationRow({
  conversation,
  now,
  href,
  open,
}: {
  conversation: Schemas["Conversation"];
  now: Date;
  href: string;
  open: boolean;
}) {
  const { other, last_message: last, unread } = conversation;
  const timestamp = conversationTimestamp(conversation);
  const mine = last && last.sender_id !== other.attendee_id;

  // The accessible name is the person plus the unread count, not the whole preview.
  return (
    <Link
      href={href}
      aria-current={open ? "page" : undefined}
      aria-label={
        unread > 0
          ? `Open conversation with ${other.full_name}, ${unread} unread`
          : `Open conversation with ${other.full_name}`
      }
      className={cn(
        "flex items-center gap-3 px-3 py-3 hover:bg-paper lg:px-4",
        open && "bg-paper",
      )}
    >
      <span className="shrink-0">
        <Avatar name={other.full_name} src={other.photo_url} size={48} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
            {other.full_name}
          </span>
          {timestamp && (
            <time
              dateTime={timestamp}
              className="shrink-0 text-xs text-muted"
              title={new Date(timestamp).toLocaleString()}
            >
              {conversationTimeLabel(timestamp, now)}
            </time>
          )}
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-sm",
              unread > 0 ? "font-semibold text-ink" : "text-muted",
            )}
          >
            {!conversation.can_send
              ? "Connection ended"
              : last
                ? `${mine ? "You: " : ""}${last.body}`
                : "No messages yet"}
          </span>
          {unread > 0 && <Badge tone="accent">{badgeCount(unread)}</Badge>}
        </span>
      </span>
    </Link>
  );
}
