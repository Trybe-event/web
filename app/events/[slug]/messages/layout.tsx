import type { ReactNode } from "react";

import { ChatShell } from "@/components/messaging/chat-shell";
import { requireEventWorkspace } from "@/lib/event-workspace";

// The chats from connections made at this event.
export default async function EventMessagesLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const workspace = await requireEventWorkspace(slug);
  if (workspace.kind !== "member") return null;
  return (
    <ChatShell scope={{ eventId: workspace.event.id, slug }}>
      {children}
    </ChatShell>
  );
}
