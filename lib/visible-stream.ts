// The notification stream is held open only while someone can see the page. A tab
// left in the background closes its stream after HIDDEN_GRACE_MS (a quick switch to
// another tab keeps it), and opens a new one when it is shown again. Every stream
// costs an open connection through the web proxy and the API, so a forgotten tab
// should not hold one for hours.
//
// Some networks and proxies break long-lived connections. When the stream fails
// STREAM_FAILURES times without opening, or the browser gives up on it, the tab
// switches to polling: it asks for news every POLL_MS while visible, not at all while
// hidden, and at once when shown again. After STREAM_RETRY_MS it tries the stream
// again, so a network that recovers goes back to instant updates.

export const HIDDEN_GRACE_MS = 60_000;
export const STREAM_FAILURES = 3;
export const POLL_MS = 15_000;
export const STREAM_RETRY_MS = 5 * 60_000;

const CLOSED = 2; // EventSource.CLOSED: the browser will not reconnect by itself

type Env = {
  document: Pick<
    Document,
    "visibilityState" | "addEventListener" | "removeEventListener"
  >;
  EventSource: new (url: string) => EventSource;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
};

const browser = (): Env => ({
  document,
  EventSource,
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id as number),
});

// streamWhileVisible opens url as an EventSource and hands each new one to attach.
// resumed is true for a stream opened after an earlier one was closed, when events in
// between were not delivered: the caller should fetch what it missed. poll fetches the
// latest state; it runs instead of the stream while the stream cannot connect. It
// returns a function that closes everything and stops watching the page.
export function streamWhileVisible(
  url: string,
  attach: (source: EventSource, resumed: boolean) => void,
  poll: () => void,
  env: Env = browser(),
): () => void {
  const visible = () => env.document.visibilityState !== "hidden";
  let polling = false;
  let source: EventSource | undefined;
  let opened = false;
  let closing: unknown;
  let nextPoll: unknown;
  let retry: unknown;

  const clear = (id: unknown) => {
    if (id !== undefined) env.clearTimeout(id);
    return undefined;
  };
  const closeStream = () => {
    source?.close();
    source = undefined;
  };

  const schedulePoll = () => {
    nextPoll = env.setTimeout(() => {
      nextPoll = undefined;
      if (!polling || !visible()) return;
      poll();
      schedulePoll();
    }, POLL_MS);
  };

  const fallBack = () => {
    closeStream();
    polling = true;
    retry = env.setTimeout(() => {
      retry = undefined;
      polling = false;
      nextPoll = clear(nextPoll);
      open();
    }, STREAM_RETRY_MS);
    if (visible()) {
      poll();
      schedulePoll();
    }
  };

  const openStream = () => {
    const current = new env.EventSource(url);
    source = current;
    let failures = 0;
    current.addEventListener("open", () => {
      failures = 0;
    });
    current.addEventListener("error", () => {
      if (source !== current) return;
      failures += 1;
      if (current.readyState === CLOSED || failures >= STREAM_FAILURES)
        fallBack();
    });
    attach(current, opened);
    opened = true;
  };

  function open() {
    closing = clear(closing);
    if (!visible()) return;
    if (polling) {
      // Shown again while polling: catch up now, then keep the rhythm.
      if (nextPoll === undefined) {
        poll();
        schedulePoll();
      }
      return;
    }
    if (!source) openStream();
  }

  const changed = () => {
    if (visible()) return open();
    if (polling) nextPoll = clear(nextPoll);
    else if (source && closing === undefined)
      closing = env.setTimeout(() => {
        closing = undefined;
        closeStream();
      }, HIDDEN_GRACE_MS);
  };

  env.document.addEventListener("visibilitychange", changed);
  open();
  return () => {
    env.document.removeEventListener("visibilitychange", changed);
    closing = clear(closing);
    nextPoll = clear(nextPoll);
    retry = clear(retry);
    polling = false;
    closeStream();
  };
}
