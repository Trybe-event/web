"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  MailWarning,
  Settings,
  X,
} from "lucide-react";

import {
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  buttonClass,
  Dialog,
  EmptyState,
  Skeleton,
  useToast,
} from "@/components/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { api, errorMessage } from "@/lib/api/client";
import {
  aboutEmail,
  GMAIL_SEARCH_URL,
  TRYBE_SENDER,
  notificationHref,
  type Workspace,
} from "@/lib/notifications/links";
import type { Schemas } from "@/lib/api/client";
import { fetchPendingRequests } from "@/lib/connection-reads";
import { connectionsChanged } from "@/lib/live-events";
import { useConnectionsLive } from "@/lib/use-connections-live";

import {
  NOTIFICATIONS_EVENT,
  useNotificationStream,
} from "./use-notification-stream";

const KIND_LABELS: Record<Schemas["Notification"]["kind"], string> = {
  connection_request: "Connection request",
  connection_accepted: "Connected",
  message: "Message",
  organizer_update: "Event update",
  question_answered: "Your question",
  welcome: "Welcome email",
  registered: "Registration email",
  registration_milestone: "Registrations",
  checkin_milestone: "Check-ins",
  question_asked: "Questions",
  report_received: "Reports",
  event_taken_down: "Event taken down",
  event_put_back: "Event is back",
  verification_submitted: "Verification",
  verification_decided: "Verification",
  platform_update: "From Trybe",
};

const EMPTY: Record<Workspace, string> = {
  attendee: "Connection requests, replies and event updates show up here.",
  organizer:
    "Registration and check-in milestones and new attendee questions show up here.",
  admin: "New reports and business details to review show up here.",
};

// The order to act: newest first, like the API list.
function timeLabel(iso: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function broadcastUnread(unread: number) {
  if (typeof window !== "undefined")
    window.dispatchEvent(
      new CustomEvent(NOTIFICATIONS_EVENT, { detail: { unread } }),
    );
}

// NotificationCenter is the list inside the bell's dropdown panel: compact, scrolling
// on its own, and calling onNavigate when the reader leaves so the panel closes.
export function NotificationCenter({
  workspace = "attendee",
  onNavigate,
}: {
  workspace?: Workspace;
  onNavigate?: () => void;
}) {
  const { items, unread, failure, loading, markRead, markAllRead } =
    useNotificationStream();
  const [actingId, setActingId] = useState<string | null>(null);
  const pendingAction = useRef(false);
  // The requests still waiting for an answer, from the server: one answered elsewhere, or
  // before the bell was reopened, offers no buttons.
  const [pendingRequests, setPendingRequests] = useState<Set<string>>(
    () => new Set(),
  );
  const toast = useToast();
  const router = useRouter();
  // Event notifications link to the event by its code, from the attendee's own events.
  const [slugByEventId, setSlugByEventId] = useState<Map<string, string>>(
    () => new Map(),
  );
  // The notification about an email whose "find it in spam" help is open.
  const [emailHelp, setEmailHelp] = useState<Schemas["Notification"] | null>(
    null,
  );
  useEffect(() => {
    if (workspace !== "attendee") return;
    api
      .GET("/me/events")
      .then(({ data }) => {
        if (data)
          setSlugByEventId(
            new Map(
              data.items
                .filter((item) => item.event.slug)
                .map((item) => [item.event.id, item.event.slug as string]),
            ),
          );
      })
      .catch(() => {});
  }, [workspace]);

  const loadPending = useCallback(() => {
    if (workspace !== "attendee") return;
    void fetchPendingRequests("incoming").then(({ items }) => {
      if (items)
        setPendingRequests(
          new Set(items.filter((r) => r.status === "pending").map((r) => r.id)),
        );
    });
  }, [workspace]);
  useEffect(loadPending, [loadPending]);
  useConnectionsLive(loadPending);

  useEffect(() => broadcastUnread(unread), [unread]);

  // Opening a notification marks it read, then goes where it points.
  // Email notifications open the spam help instead.
  function open(n: Schemas["Notification"], href: string) {
    if (!n.read) void markRead([n.id]);
    if (aboutEmail(n.kind)) setEmailHelp(n);
    else {
      onNavigate?.();
      router.push(href);
    }
  }

  async function act(
    notification: Schemas["Notification"],
    action: "accept" | "reject",
  ) {
    if (
      pendingAction.current ||
      !notification.subject_id ||
      notification.kind !== "connection_request" ||
      !pendingRequests.has(notification.subject_id)
    )
      return;
    pendingAction.current = true;
    const requestId = notification.subject_id;
    setActingId(notification.id);
    try {
      const { data, error, response } = await api.POST(
        "/connection-requests/{requestId}/{action}",
        {
          params: { path: { requestId, action } },
        },
      );
      if (!response.ok || error || !data) {
        toast(
          errorMessage(error, `The request wasn't ${action}ed. Try again.`),
        );
        return;
      }
      setPendingRequests(
        (previous) => new Set([...previous].filter((id) => id !== requestId)),
      );
      connectionsChanged();
      toast(action === "accept" ? "Connected." : "Request declined.");
      // The acted request stays in the list, just already read — the decision
      // never disappears.
      await markRead([notification.id]);
    } catch {
      toast(
        "The request could not be confirmed. Check your connections before trying again.",
      );
    } finally {
      pendingAction.current = false;
      setActingId(null);
    }
  }

  return (
    <div className="flex max-h-[min(72vh,440px)] flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-base font-bold">
          Notifications
          {unread > 0 && <UnreadBadge unread={unread} />}
        </h2>
        <div className="flex items-center gap-2">
          {unread > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (await markAllRead()) toast("All caught up.");
              }}
            >
              <CheckCheck size={15} aria-hidden="true" /> Mark all read
            </Button>
          ) : (
            !loading &&
            items.length > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <CheckCheck size={14} aria-hidden="true" /> All read
              </span>
            )
          )}
          {workspace === "attendee" && (
            <Link
              href="/attendee/notifications/preferences"
              onClick={onNavigate}
              aria-label="Notification preferences"
              title="Notification preferences"
              className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:text-ink"
            >
              <Settings size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {failure && (
        <div className="px-4 pt-3">
          <Alert>{failure}</Alert>
        </div>
      )}

      <div className="flex flex-col gap-2 overflow-y-auto overscroll-contain p-3">
        {loading && items.length === 0 && (
          <>
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </>
        )}
        {!loading && items.length === 0 && (
          <EmptyState title="No notifications yet">
            {EMPTY[workspace]}
          </EmptyState>
        )}
        {items.map((n) => (
          <article
            key={n.id}
            className={`flex items-start gap-3 rounded-xl border bg-surface p-3 ${n.read ? "border-line" : "border-lime"}`}
          >
            {"actor" in n && n.actor?.full_name ? (
              <Avatar name={n.actor.full_name} size={36} />
            ) : (
              <span
                aria-hidden="true"
                className="mt-0.5 rounded-full bg-lime p-2 text-lime-ink"
              >
                {aboutEmail(n.kind) ? (
                  <MailWarning size={16} />
                ) : (
                  <Bell size={16} />
                )}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {!n.read && (
                  <span
                    aria-label="Unread"
                    className="inline-block size-2 rounded-full bg-accent-ink"
                  />
                )}
                <Badge>{KIND_LABELS[n.kind]}</Badge>
                <span className="text-xs text-muted">
                  {timeLabel(n.created_at)}
                </span>
              </div>
              <Link
                href={notificationHref(n, slugByEventId, workspace)}
                onClick={(event) => {
                  event.preventDefault();
                  open(n, notificationHref(n, slugByEventId, workspace));
                }}
                className={`mt-1 block text-sm ${n.read ? "font-normal text-muted" : "font-semibold"}`}
              >
                {n.text}
              </Link>
              {n.kind === "connection_request" &&
                n.subject_id &&
                pendingRequests.has(n.subject_id) && (
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      loading={actingId === n.id}
                      disabled={actingId !== null}
                      onClick={() => act(n, "accept")}
                    >
                      <Check size={14} aria-hidden="true" /> Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={actingId === n.id}
                      disabled={actingId !== null}
                      onClick={() => act(n, "reject")}
                    >
                      <X size={14} aria-hidden="true" /> Decline
                    </Button>
                  </div>
                )}
              {aboutEmail(n.kind) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => open(n, "")}>
                    <MailWarning size={14} aria-hidden="true" /> Mark as not
                    spam
                  </Button>
                </div>
              )}
              {n.kind !== "connection_request" &&
                !aboutEmail(n.kind) &&
                !n.read && (
                  <div className="mt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void markRead([n.id])}
                    >
                      Mark read
                    </Button>
                  </div>
                )}
            </div>
          </article>
        ))}
      </div>
      <Link
        href={`/${workspace}/updates`}
        onClick={onNavigate}
        className="border-t border-line px-4 py-3 text-center text-sm font-semibold hover:underline"
      >
        Updates from Trybe
      </Link>
      <SpamHelp
        notification={emailHelp}
        eventHref={
          emailHelp?.kind === "registered"
            ? notificationHref(emailHelp, slugByEventId, workspace)
            : undefined
        }
        onClose={() => setEmailHelp(null)}
      />
    </div>
  );
}

// SpamHelp explains why a Trybe email may be in spam and opens Gmail on a search for
// it, so the reader can open it and choose "Not spam". Other mail apps get the steps.
function SpamHelp({
  notification,
  eventHref,
  onClose,
}: {
  notification: Schemas["Notification"] | null;
  eventHref?: string;
  onClose: () => void;
}) {
  const registered = notification?.kind === "registered";
  return (
    <Dialog
      open={notification !== null}
      onClose={onClose}
      title={
        registered
          ? "Your registration email may be in spam"
          : "Your welcome email may be in spam"
      }
      description={
        registered
          ? "We emailed your registration details. Emails from a new sender sometimes land in spam, so you could miss your entry pass and updates from the organizer."
          : "We emailed you a welcome to Trybe. Emails from a new sender sometimes land in spam, so you could miss event updates and important messages from Trybe."
      }
      actions={
        <>
          {registered && eventHref && eventHref !== "/attendee" && (
            <ButtonLink href={eventHref} variant="secondary" onClick={onClose}>
              View event
            </ButtonLink>
          )}
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
          <a
            href={GMAIL_SEARCH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass("primary")}
          >
            <MailWarning size={16} aria-hidden="true" /> Open Gmail
          </a>
        </>
      }
    >
      <ol className="list-decimal space-y-1.5 pl-5 text-sm">
        <li>
          Choose <strong>Open Gmail</strong>. It searches your mail for{" "}
          <strong>{TRYBE_SENDER}</strong>, the address Trybe sends from.
        </li>
        <li>Open the email from Trybe.</li>
        <li>
          If Gmail shows it as spam, choose <strong>Report not spam</strong>.
          Future emails from Trybe then arrive in your inbox.
        </li>
      </ol>
      <p className="mt-3 text-sm text-muted">
        Using Outlook, Yahoo or another app? Open your Spam or Junk folder, find
        the email from {TRYBE_SENDER} and mark it as not spam or not junk.
      </p>
    </Dialog>
  );
}

function UnreadBadge({ unread }: { unread: number }) {
  return (
    <span
      aria-label={`${unread} unread notifications`}
      className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-paper"
    >
      {unread > 99 ? "99+" : unread}
    </span>
  );
}
