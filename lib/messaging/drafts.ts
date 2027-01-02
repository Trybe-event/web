"use client";

import { useSyncExternalStore } from "react";

// Text typed but not sent, kept while moving between chats and when a send fails after
// its chat was left. Lives in this page's memory only, and is never stored.

const drafts = new Map<string, string>();
const watchers = new Set<() => void>();

export function setDraft(key: string, update: (current: string) => string) {
  const text = update(drafts.get(key) ?? "");
  if (text) drafts.set(key, text);
  else drafts.delete(key);
  for (const changed of watchers) changed();
}

function subscribe(changed: () => void) {
  watchers.add(changed);
  return () => watchers.delete(changed);
}

export const useDraft = (key: string) =>
  useSyncExternalStore(
    subscribe,
    () => drafts.get(key) ?? "",
    () => "",
  );
