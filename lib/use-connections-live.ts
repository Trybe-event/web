"use client";

import { useEffect } from "react";

import { subscribeLive } from "./live-events";

// Calls `reload` when the viewer's connection requests or connections changed: the server
// pushed a connection notification, another part of this page acted on one, or the stream
// reopened after a gap. `reload` must keep its identity between renders.
export function useConnectionsLive(reload: () => void) {
  useEffect(
    () =>
      subscribeLive({
        message: (data) => {
          try {
            const { kind } = JSON.parse(data) as { kind: string };
            if (kind.startsWith("connection_")) reload();
          } catch {
            // An unreadable event says nothing about connections.
          }
        },
        connections: reload,
        resync: reload,
      }),
    [reload],
  );
}
