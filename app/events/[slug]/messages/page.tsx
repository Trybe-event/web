import type { Metadata } from "next";

import { ChooseChat } from "@/components/messaging/chat-shell";

export const metadata: Metadata = { title: "Messages at this event" };

// The layout checks membership and shows the list of this event's chats.
export default function EventMessagesPage() {
  return <ChooseChat />;
}
