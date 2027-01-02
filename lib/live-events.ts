import { streamWhileVisible } from "./visible-stream";

// One notification stream per tab, shared by every live part of the page (the bell,
// the notification panel, the inbox and its badge), so the server holds one
// connection per open tab and the page never polls. The stream opens with the first
// subscriber and closes with the last.

export type LiveListener = {
  // A pushed notification's JSON payload.
  message?: (data: string) => void;
  // Something in the viewer's chats changed: a message, a read, a block or a disconnect.
  chat?: () => void;
  // The viewer's activity log has new entries; reload it.
  activity?: () => void;
  // The banner, maintenance or sign-ups changed; reload them.
  platform?: () => void;
  // This page changed a connection or a request; reload them.
  connections?: () => void;
  // The stream (re)opened after a gap; fetch what may have been missed.
  resync?: () => void;
  // The stream opened (true, every time) or dropped. Chats also reload when it opens, so a
  // message sent while it was opening is not missed.
  connected?: (open: boolean) => void;
};

const listeners = new Set<LiveListener>();
const passive = new Set<LiveListener>();
let stop: (() => void) | undefined;

function each(call: (listener: LiveListener) => void) {
  for (const listener of [...listeners, ...passive]) call(listener);
}

// Tells the other live parts of this page that the viewer just acted on a connection
// request, because the server notifies only the other person.
export function connectionsChanged() {
  each((l) => l.connections?.());
}

// Hears the stream while something else on the page keeps it open, and never opens it: for
// what is also on pages of people who aren't signed in, whom the server would refuse.
export function listenLive(listener: LiveListener): () => void {
  passive.add(listener);
  return () => passive.delete(listener);
}

export function subscribeLive(listener: LiveListener): () => void {
  listeners.add(listener);
  if (!stop)
    stop = streamWhileVisible(
      "/api/notifications/stream",
      (source, resumed) => {
        let missed = resumed;
        // The API names its events; the plain message handler hears only unnamed ones.
        source.addEventListener("notification", (event) =>
          each((l) => l.message?.((event as MessageEvent<string>).data)),
        );
        source.addEventListener("chat", () => each((l) => l.chat?.()));
        source.addEventListener("activity", () => each((l) => l.activity?.()));
        source.addEventListener("platform", () => each((l) => l.platform?.()));
        source.onopen = () => {
          each((l) => l.connected?.(true));
          if (missed) {
            missed = false;
            each((l) => l.resync?.());
          }
        };
        source.onerror = () => {
          if (source.readyState !== EventSource.OPEN) {
            missed = true;
            each((l) => l.connected?.(false));
          }
        };
      },
    );
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stop?.();
      stop = undefined;
    }
  };
}
