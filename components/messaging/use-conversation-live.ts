"use client";

import { useEffect, useRef, useState } from "react";

import { api } from "@/lib/api/client";
import {
  PING_INTERVAL_MS,
  chatSocketUrl,
  endsAccess,
  parseServerFrame,
  pingFrame,
  reconnectDelay,
  shouldReconnect,
  socketOrigin,
  subscribeFrame,
} from "@/lib/messaging/chat-socket";
import type { Message } from "@/lib/messaging/thread";

// MSW answers fetch, not WebSocket, and a deployment may not configure the public API
// origin. Then the thread has no live updates (status "offline"); it never polls.
const mockMode = process.env.NEXT_PUBLIC_API_MOCKS === "1";
const TICKET_PATH = "/ws/tickets";

export type LiveStatus = "connecting" | "live" | "retrying" | "offline";

type LiveHandlers = {
  conversationId: string;
  enabled: boolean;
  /** New or updated messages, from a socket frame or a REST refresh. */
  onMessages: (messages: Message[]) => void;
  /** The socket reopened after a gap; history must be fetched again. */
  onReconnect: () => void;
  /** A block or disconnect ended access; stop offering the composer. */
  onAccessEnded: () => void;
};

/**
 * Keeps one thread live (web#19). The socket is authorized with a single-use
 * ticket, reopened with exponential backoff, and every reopen asks the caller to
 * backfill from REST — the socket only tells us something arrived, never where
 * the conversation stands. Merge rules drop duplicates.
 */
export function useConversationLive({
  conversationId,
  enabled,
  onMessages,
  onReconnect,
  onAccessEnded,
}: LiveHandlers): { status: LiveStatus } {
  // Without a socket origin (mock mode, or none configured) there is nothing to open.
  const origin = mockMode ? null : socketOrigin();
  const [status, setStatus] = useState<LiveStatus>(
    origin ? "connecting" : "offline",
  );
  const messagesRef = useRef(onMessages);
  const reconnectRef = useRef(onReconnect);
  const accessEndedRef = useRef(onAccessEnded);
  useEffect(() => {
    messagesRef.current = onMessages;
    reconnectRef.current = onReconnect;
    accessEndedRef.current = onAccessEnded;
  }, [onMessages, onReconnect, onAccessEnded]);

  useEffect(() => {
    if (!enabled) return;

    if (!origin || typeof WebSocket === "undefined") return;

    let active = true;
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let ping: ReturnType<typeof setInterval> | null = null;
    let attempt = 0;
    let openedBefore = false;

    const schedule = () => {
      if (!active) return;
      setStatus("retrying");
      retry = setTimeout(() => void connect(), reconnectDelay(attempt));
      attempt += 1;
    };

    const connect = async () => {
      // A ticket works once, within 60 s, so every attempt asks for a new one.
      const { data } = await api.POST(TICKET_PATH);
      if (!active) return;
      const url = data ? chatSocketUrl(origin, data.ticket) : null;
      if (!url) {
        schedule();
        return;
      }

      socket = new WebSocket(url);
      socket.onopen = () => {
        if (!active) return;
        attempt = 0;
        setStatus("live");
        socket?.send(JSON.stringify(subscribeFrame(conversationId)));
        if (ping) clearInterval(ping);
        ping = setInterval(
          () => socket?.send(JSON.stringify(pingFrame())),
          PING_INTERVAL_MS,
        );
        if (openedBefore) reconnectRef.current();
        openedBefore = true;
      };
      socket.onmessage = (event) => {
        const frame = parseServerFrame(event.data);
        if (!frame) return;
        if (frame.type === "message") {
          if (frame.message.conversation_id === conversationId)
            messagesRef.current([frame.message]);
          return;
        }
        // A block, disconnect or rejected subscription ends this thread for
        // good, so stop instead of reconnecting into the same answer. Other
        // frames (subscribed, pong, rate limits) need no action.
        if (endsAccess(frame, conversationId)) {
          active = false;
          setStatus("offline");
          accessEndedRef.current();
          socket?.close(1000);
        }
      };
      socket.onclose = (event) => {
        if (ping) clearInterval(ping);
        ping = null;
        if (!active) return;
        if (shouldReconnect(event.code)) {
          schedule();
        } else {
          setStatus("offline");
        }
      };
      socket.onerror = () => {
        // onclose runs after onerror and owns the retry decision.
        socket?.close();
      };
    };

    void connect();
    return () => {
      active = false;
      if (retry) clearTimeout(retry);
      if (ping) clearInterval(ping);
      socket?.close(1000);
    };
  }, [conversationId, enabled, origin]);

  return { status };
}
