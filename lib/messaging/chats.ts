"use client";

import { useSyncExternalStore } from "react";

import { api, errorMessage } from "../api/client";
import { subscribeLive } from "../live-events";
import { refresher } from "../refresher";
import { orderedConversations, type Conversation } from "./inbox";

// The viewer's chats, read once for the whole page: the list, the open chat and the inbox
// count all show this copy, so they agree and one event costs one request.

const GAP_MS = 5_000;

export type Chats = {
  // Undefined until the first answer. A failed reload keeps the last confirmed list.
  items?: Conversation[];
  // When the list was asked for, so nothing newer than this is missing from it by mistake.
  loadedAt?: Date;
  failure: string | null;
};

const NONE: Chats = { failure: null };
let chats = NONE;
let close: (() => void) | undefined;
let retry: (() => void) | undefined;
const watchers = new Set<() => void>();

function open() {
  let live = true;
  const { refresh, stop } = refresher(async (signal) => {
    const askedAt = new Date();
    const result = await api
      .GET("/conversations", { signal })
      .catch(() => undefined);
    if (!live) return true;
    const ok = Boolean(result?.response.ok && result.data);
    chats =
      ok && result?.data
        ? {
            items: orderedConversations(result.data.items),
            loadedAt: askedAt,
            failure: null,
          }
        : {
            ...chats,
            failure: errorMessage(
              result?.error,
              "We couldn't load your chats. Check your connection and try again.",
            ),
          };
    for (const changed of watchers) changed();
    return ok;
  }, GAP_MS);
  const unsubscribe = subscribeLive({
    chat: () => refresh(),
    // An accepted request starts a chat: one accepted here, or by the other person.
    connections: () => refresh(true),
    message: (data) => {
      if (data.includes('"connection_accepted"')) refresh();
    },
    connected: (isOpen) => {
      if (isOpen) refresh();
    },
  });
  refresh();
  retry = () => refresh(true);
  close = () => {
    live = false;
    stop();
    unsubscribe();
    // The next person to sign in on this page starts with nothing.
    chats = NONE;
  };
}

function subscribe(changed: () => void) {
  watchers.add(changed);
  if (watchers.size === 1) open();
  return () => {
    watchers.delete(changed);
    if (watchers.size === 0) close?.();
  };
}

export const useChats = () =>
  useSyncExternalStore(
    subscribe,
    () => chats,
    () => NONE,
  );

export const reloadChats = () => retry?.();
