import type { Metadata } from "next";

import { ChooseChat } from "@/components/messaging/chat-shell";

export const metadata: Metadata = { title: "Chats" };

// The layout guards the page and shows the list of chats.
export default function InboxPage() {
  return <ChooseChat />;
}
