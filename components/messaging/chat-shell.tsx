"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/components/ui";
import type { EventScope } from "@/lib/event-scope";

import { InboxList } from "./inbox-list";

// The chat screen: on a phone the list or one full-screen chat, on a wide screen the list
// beside the open chat. globals.css gives it the height left under the page's header.
export function ChatShell({
  scope,
  children,
}: {
  scope?: EventScope;
  children: ReactNode;
}) {
  const { conversationId } = useParams<{ conversationId?: string }>();
  return (
    <div className="chat-shell lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden lg:rounded-xl lg:border lg:border-line lg:bg-surface">
      <section
        aria-label="Chats"
        className={cn(
          "min-h-0 lg:overflow-y-auto lg:border-r lg:border-line",
          conversationId && "max-lg:hidden",
        )}
      >
        <InboxList scope={scope} openId={conversationId} />
      </section>
      <section
        aria-label="Chat"
        className={cn(
          "min-h-0 min-w-0",
          conversationId
            ? "max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:bg-surface"
            : "max-lg:hidden",
        )}
      >
        {children}
      </section>
    </div>
  );
}

// What the wide screen shows beside the list before a chat is opened.
export function ChooseChat() {
  return (
    <p className="grid h-full place-items-center p-6 text-center text-sm text-muted">
      Choose a chat, or message one of your connections to start one.
    </p>
  );
}
