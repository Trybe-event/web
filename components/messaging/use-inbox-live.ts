"use client";

import { useEffect, useState } from "react";

import { refreshesInbox } from "@/lib/messaging/inbox";
import { subscribeLive } from "@/lib/live-events";

// Fired on the window after a refresh, so the nav badge (a separate component)
// can update without opening its own stream.
export const INBOX_UPDATED_EVENT = "trybe:inbox";

/**
 * Live inbox updates (web#18). The contract's notification stream carries a
 * `message` notification for every new message; when one arrives the caller
 * refetches `/me/unread` and `/conversations` rather than guessing the new
 * count. Any other notification kind leaves the inbox alone.
 *
 * `revision` changes whenever the caller should refetch. It also changes when
 * the stream reopens after a gap, because the events dropped while the tab
 * couldn't hold a connection are not replayed to this page.
 */
export function useInboxLive(): number {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const bump = () => setRevision((value) => value + 1);
    return subscribeLive({
      message: (data) => {
        try {
          const notification = JSON.parse(data) as {
            kind: Parameters<typeof refreshesInbox>[0]["kind"];
            read: boolean;
          };
          if (refreshesInbox(notification)) bump();
        } catch {
          // A frame we can't read is not evidence of a new message; the next
          // event or reconnect corrects the counts.
        }
      },
      resync: bump,
    });
  }, []);

  return revision;
}
