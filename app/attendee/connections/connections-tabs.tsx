"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";

import {
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  Dialog,
  EmptyState,
  Skeleton,
} from "@/components/ui";
import { api, errorMessage, type Schemas } from "@/lib/api/client";
import { connectionsChanged } from "@/lib/live-events";
import { useConnectionsLive } from "@/lib/use-connections-live";
import {
  connectionsAt,
  requestsAt,
  scopedPaths,
  type EventScope,
} from "@/lib/event-scope";
import {
  fetchPendingRequests,
  fetchAcceptedConnections,
} from "@/lib/connection-reads";
import {
  TAB_EMPTY,
  TAB_ORDER,
  actionFailureMessage,
  actionLabel,
  actionList,
  actionSuccessMessage,
  conflict,
  connectedLabel,
  eventSlugs,
  indexOfId,
  insertAt,
  orderedConnections,
  orderedRequests,
  pendingOnly,
  profileHref,
  refetchAfter,
  removeById,
  requestedLabel,
  retryable,
  sharedProfile,
  subtitleOf,
  tabId,
  tabLabel,
  tabPanelId,
  type ConnectionAction,
  type RequestList,
  type Tab,
} from "@/lib/connections";

type Request = Schemas["ConnectionRequest"];
type Connection = Schemas["Connection"];

type Notice = { tone: "danger" | "success"; message: string };
// A failed action is retried from the notice, not from the row it belonged to:
// the row may be gone from the list while the error is still on screen.
type Retry =
  | { kind: "request"; request: Request; action: ConnectionAction }
  | { kind: "connection"; connection: Connection };

const EMPTY_SLUGS = new Map<string, string>();

const INTRO = {
  all: "Answer requests from people at your events, or see who you're already connected with.",
  connections: "People you've connected with at your events.",
  requests:
    "Answer requests from people at your events, or check the ones you sent.",
};

// The lists come straight from the API: GET /me/connection-requests (incoming and
// outgoing) and GET /me/connections. The page never derives a connection from a
// request id — accepting refetches the accepted list, which only the server fills.
export function ConnectionsTabs({
  mode = "all",
  scope,
}: {
  mode?: "all" | "connections" | "requests";
  // Inside an event: only requests and connections from that event.
  scope?: EventScope;
} = {}) {
  const { people } = scopedPaths(scope);
  const visibleTabOrder: readonly Tab[] =
    mode === "connections"
      ? ["connected"]
      : mode === "requests"
        ? ["incoming", "outgoing"]
        : TAB_ORDER;
  const [loading, setLoading] = useState(true);
  const [loadFailure, setLoadFailure] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<Request[]>([]);
  const [outgoing, setOutgoing] = useState<Request[]>([]);
  const [connected, setConnected] = useState<Connection[]>([]);
  const [slugByEventId, setSlugByEventId] =
    useState<Map<string, string>>(EMPTY_SLUGS);
  const [tab, setTab] = useState<Tab>(
    mode === "connections" ? "connected" : "incoming",
  );
  const [actingId, setActingId] = useState<string | null>(null);
  const [actingAction, setActingAction] = useState<ConnectionAction | null>(
    null,
  );
  const [notice, setNotice] = useState<Notice | null>(null);
  const [retry, setRetry] = useState<Retry | null>(null);
  const [confirming, setConfirming] = useState<Connection | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const mutationPending = useRef(false);
  const router = useRouter();
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  const requestList = useCallback(
    (list: RequestList) => (list === "incoming" ? incoming : outgoing),
    [incoming, outgoing],
  );

  const setRequestList = useCallback((list: RequestList, items: Request[]) => {
    if (list === "incoming") setIncoming(items);
    else setOutgoing(items);
  }, []);

  const loadRequests = useCallback(async () => {
    const [incomingResult, outgoingResult] = await Promise.all([
      fetchPendingRequests("incoming"),
      fetchPendingRequests("outgoing"),
    ]);
    setIncoming(
      orderedRequests(
        pendingOnly(requestsAt(incomingResult.items ?? [], scope)),
      ),
    );
    setOutgoing(
      orderedRequests(
        pendingOnly(requestsAt(outgoingResult.items ?? [], scope)),
      ),
    );
    return incomingResult.error ?? outgoingResult.error ?? null;
  }, [scope]);

  const loadConnections = useCallback(async () => {
    const result = await fetchAcceptedConnections();
    setConnected(orderedConnections(connectionsAt(result.items ?? [], scope)));
    return result.error;
  }, [scope]);

  const reload = useCallback(async () => {
    const [requestFailure, connectionFailure] = await Promise.all([
      loadRequests(),
      loadConnections(),
    ]);
    setLoadFailure(requestFailure ?? connectionFailure);
  }, [loadRequests, loadConnections]);

  // An action on this page reloads the lists itself when it finishes.
  useConnectionsLive(
    useCallback(() => {
      if (!mutationPending.current) void reload();
    }, [reload]),
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      await Promise.all([
        reload(),
        // Memberships only supply the slug a profile link needs; without them the
        // cards simply carry no link, so this failure isn't a page failure.
        api
          .GET("/me/events")
          .then(({ data }) => {
            if (active && data) setSlugByEventId(eventSlugs(data.items));
          })
          .catch(() => {
            if (active) setSlugByEventId(EMPTY_SLUGS);
          }),
      ]);
      if (active) setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [reload]);

  async function refreshLists() {
    setLoading(true);
    await reload();
    setLoading(false);
  }

  async function act(request: Request, action: ConnectionAction) {
    if (mutationPending.current) return;
    mutationPending.current = true;
    try {
      const list = actionList(action);
      const listBefore = requestList(list);
      const indexBefore = indexOfId(listBefore, request.id);
      setActingId(request.id);
      setActingAction(action);
      setNotice(null);
      setRetry(null);
      // Optimistic: the row leaves the list its action belongs to. An accept adds
      // nothing here, because only the server can issue a connection.
      setRequestList(list, removeById(listBefore, request.id));

      let status: number | undefined;
      let failure: { code?: string; message?: string } | null = null;
      try {
        const result = await api.POST(
          "/connection-requests/{requestId}/{action}",
          { params: { path: { requestId: request.id, action } } },
        );
        status = result.response.status;
        failure =
          (result.error as { code?: string; message?: string } | undefined) ??
          null;
      } catch {
        status = undefined; // the request never reached the server
      }

      if (failure || status === undefined || status >= 400) {
        setRequestList(list, insertAt(listBefore, indexBefore, request));
        setNotice({
          tone: "danger",
          message: actionFailureMessage(action, failure, status),
        });
        if (retryable(status)) setRetry({ kind: "request", request, action });
        // A conflict means someone else decided first: show the server's state.
        if (conflict(failure, status)) await reload();
        return;
      }

      // The server's answer decides the lists: an acceptance only exists in
      // GET /me/connections, so both lists are refetched before the notice.
      const connectionFailure = refetchAfter(action).includes("connections")
        ? await loadConnections()
        : null;
      const requestFailure = await loadRequests();
      setLoadFailure(requestFailure ?? connectionFailure);
      connectionsChanged();
      setNotice({
        tone: "success",
        message: actionSuccessMessage(action, request.other.full_name),
      });
    } finally {
      mutationPending.current = false;
      setActingId(null);
      setActingAction(null);
    }
  }

  async function disconnect(connection: Connection) {
    if (mutationPending.current) return;
    mutationPending.current = true;
    try {
      const indexBefore = indexOfId(connected, connection.id);
      setActingId(connection.id);
      setActingAction(null);
      setNotice(null);
      setRetry(null);
      setConnected(removeById(connected, connection.id));

      let status: number | undefined;
      let failure: { message?: string } | null = null;
      try {
        const result = await api.DELETE("/connections/{connectionId}", {
          params: { path: { connectionId: connection.id } },
        });
        status = result.response.status;
        failure = (result.error as { message?: string } | undefined) ?? null;
      } catch {
        status = undefined;
      }
      setConfirming(null);

      if (failure || status === undefined || status >= 400) {
        setConnected(insertAt(connected, indexBefore, connection));
        setNotice({
          tone: "danger",
          message: errorMessage(failure, "We couldn't disconnect. Try again."),
        });
        if (retryable(status)) setRetry({ kind: "connection", connection });
        return;
      }
      setNotice({
        tone: "success",
        message: `You're no longer connected with ${connection.other.full_name}.`,
      });
    } finally {
      mutationPending.current = false;
      setActingId(null);
    }
  }

  // A conversation exists only once someone opens it (POST
  // /connections/{id}/conversation); the server returns the existing one on repeat.
  async function openConversation(connection: Connection) {
    if (openingId) return;
    setOpeningId(connection.id);
    setNotice(null);
    setRetry(null);
    try {
      const { data, error } = await api.POST(
        "/connections/{connectionId}/conversation",
        { params: { path: { connectionId: connection.id } } },
      );
      if (data) {
        router.push(scopedPaths(scope).conversation(data.id));
        return;
      }
      setNotice({
        tone: "danger",
        message: errorMessage(
          error,
          `We couldn't open your conversation with ${connection.other.full_name}. Try again.`,
        ),
      });
    } catch {
      setNotice({
        tone: "danger",
        message: `We couldn't open your conversation with ${connection.other.full_name}. Try again.`,
      });
    }
    setOpeningId(null);
  }

  function runRetry() {
    if (!retry) return;
    if (retry.kind === "request") void act(retry.request, retry.action);
    else void disconnect(retry.connection);
  }

  function selectTab(next: Tab) {
    setTab(next);
    tabRefs.current[next]?.focus();
  }

  // Arrow keys move between tabs, Home and End jump to the ends: the pattern a
  // tablist is expected to follow when it is reached by keyboard.
  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = visibleTabOrder.indexOf(tab);
    const last = visibleTabOrder.length - 1;
    let next: Tab | undefined;
    if (event.key === "ArrowRight")
      next = visibleTabOrder[(current + 1) % visibleTabOrder.length];
    else if (event.key === "ArrowLeft")
      next =
        visibleTabOrder[
          (current - 1 + visibleTabOrder.length) % visibleTabOrder.length
        ];
    else if (event.key === "Home") next = visibleTabOrder[0];
    else if (event.key === "End") next = visibleTabOrder[last];
    if (!next) return;
    event.preventDefault();
    selectTab(next);
  }

  const counts: Record<Tab, number> = {
    incoming: incoming.length,
    outgoing: outgoing.length,
    connected: connected.length,
  };

  const requests: Record<RequestList, Request[]> = { incoming, outgoing };

  return (
    <div
      className={
        mode === "all"
          ? "mx-auto w-full max-w-2xl px-4 py-8"
          : "attendee-network-list"
      }
    >
      {mode === "all" ? (
        <h1 className="text-3xl font-bold">Your connections</h1>
      ) : (
        <h2 className="attendee-list-heading">
          {mode === "connections" ? "Connections" : "Connection requests"}
        </h2>
      )}
      <p className="mt-2 text-muted">{INTRO[mode]}</p>

      {loadFailure && (
        <div className="mt-6">
          <Alert>{loadFailure}</Alert>
          <Button
            className="mt-3"
            variant="secondary"
            onClick={refreshLists}
            disabled={loading}
          >
            Reload connections
          </Button>
        </div>
      )}

      {notice && (
        <div className="mt-6">
          <Alert tone={notice.tone}>{notice.message}</Alert>
          {retry && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={runRetry}
            >
              Try again
            </Button>
          )}
        </div>
      )}

      {loading ? (
        <div className="mt-8 flex flex-col gap-3">
          <div className="flex gap-2">
            <Skeleton className="h-10 w-32" />
            <Skeleton className="h-10 w-32" />
            <Skeleton className="h-10 w-32" />
          </div>
          <Skeleton className="h-40" />
        </div>
      ) : loadFailure ? null : (
        <>
          {visibleTabOrder.length > 1 && (
            <div
              role="tablist"
              aria-label="Connections"
              onKeyDown={onTabKeyDown}
              className="mt-8 flex flex-wrap gap-2"
            >
              {visibleTabOrder.map((candidate) => (
                <button
                  key={candidate}
                  type="button"
                  role="tab"
                  id={tabId(candidate)}
                  aria-selected={tab === candidate}
                  aria-controls={tabPanelId(candidate)}
                  tabIndex={tab === candidate ? 0 : -1}
                  ref={(element) => {
                    tabRefs.current[candidate] = element;
                  }}
                  onClick={() => setTab(candidate)}
                  className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
                    tab === candidate
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-surface text-ink hover:bg-paper"
                  }`}
                >
                  {tabLabel(candidate, counts[candidate])}
                </button>
              ))}
            </div>
          )}

          <section
            role="tabpanel"
            id={tabPanelId(tab)}
            aria-labelledby={
              visibleTabOrder.length > 1 ? tabId(tab) : undefined
            }
            aria-label={
              visibleTabOrder.length === 1 ? "Connections" : undefined
            }
            className="mt-6 flex flex-col gap-3"
          >
            {(tab === "connected" ? connected : requests[tab]).length === 0 ? (
              <EmptyState
                title={TAB_EMPTY[tab].title}
                action={
                  <ButtonLink href={people.href}>{people.label}</ButtonLink>
                }
              >
                <p>{TAB_EMPTY[tab].body}</p>
              </EmptyState>
            ) : tab === "connected" ? (
              connected.map((connection) => (
                <ConnectionCard
                  key={connection.id}
                  connection={connection}
                  href={profileHref(
                    slugByEventId.get(connection.origin_event_id),
                    connection.other.attendee_id,
                  )}
                  opening={openingId === connection.id}
                  onMessage={() => void openConversation(connection)}
                  onDisconnect={() => setConfirming(connection)}
                />
              ))
            ) : (
              requests[tab].map((request) => (
                <RequestCard
                  key={request.id}
                  request={request}
                  actions={
                    tab === "incoming" ? ["accept", "reject"] : ["cancel"]
                  }
                  busyAction={actingId === request.id ? actingAction : null}
                  onAction={act}
                />
              ))
            )}
          </section>
        </>
      )}

      {confirming && (
        <Dialog
          open
          onClose={() => setConfirming(null)}
          title={`Disconnect from ${confirming.other.full_name}?`}
          description="You will no longer be able to message each other. They stay in your existing conversations as history."
          actions={
            <>
              <Button variant="secondary" onClick={() => setConfirming(null)}>
                Keep connection
              </Button>
              <Button
                variant="danger"
                loading={actingId === confirming.id}
                onClick={() => void disconnect(confirming)}
              >
                Disconnect
              </Button>
            </>
          }
        />
      )}
    </div>
  );
}

function RequestCard({
  request,
  actions,
  busyAction,
  onAction,
}: {
  request: Request;
  actions: ConnectionAction[];
  busyAction: ConnectionAction | null;
  onAction: (request: Request, action: ConnectionAction) => void;
}) {
  const profile = sharedProfile(request.other);
  const subtitle = subtitleOf(profile);
  const asked = requestedLabel(request.created_at);

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <Avatar name={profile.full_name} src={profile.photo_url} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{profile.full_name}</p>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          {request.message && (
            <p className="mt-1 text-sm break-words text-muted">
              {request.message}
            </p>
          )}
          {asked && (
            <time
              dateTime={request.created_at}
              className="mt-1 block text-xs text-muted"
            >
              {asked}
            </time>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {actions.map((action) => (
          <Button
            key={action}
            size="sm"
            variant={action === "accept" ? "primary" : "secondary"}
            disabled={busyAction !== null && busyAction !== action}
            loading={busyAction === action}
            onClick={() => onAction(request, action)}
          >
            {actionLabel(action)}
          </Button>
        ))}
      </div>
    </Card>
  );
}

function ConnectionCard({
  connection,
  href,
  opening,
  onMessage,
  onDisconnect,
}: {
  connection: Connection;
  href: string | null;
  opening: boolean;
  onMessage: () => void;
  onDisconnect: () => void;
}) {
  const profile = sharedProfile(connection.other);
  const subtitle = subtitleOf(profile);
  const connectedOn = connectedLabel(connection.connected_at);

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <Avatar name={profile.full_name} src={profile.photo_url} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{profile.full_name}</p>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          {connectedOn && (
            <time
              dateTime={connection.connected_at}
              className="mt-1 block text-xs text-muted"
            >
              {connectedOn}
            </time>
          )}
        </div>
        <Badge tone="success">Connected</Badge>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          size="sm"
          loading={opening}
          onClick={onMessage}
          aria-label={`Message ${profile.full_name}`}
        >
          Message
        </Button>
        {href && (
          <ButtonLink href={href} variant="secondary" size="sm">
            View profile
          </ButtonLink>
        )}
        <Button variant="danger" size="sm" onClick={onDisconnect}>
          Disconnect
        </Button>
      </div>
    </Card>
  );
}
