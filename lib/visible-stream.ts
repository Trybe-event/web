// The notification stream is the site's only way of hearing about new data: the server
// pushes events when something changes, and nothing polls. It is held open only while
// someone can see the page. A tab left in the background closes its stream after
// HIDDEN_GRACE_MS (a quick switch to another tab keeps it), and opens a new one when it
// is shown again. EventSource reconnects by itself after a dropped connection; if the
// browser gives up (the server refused it), the stream is reopened after RECONNECT_MS.

export const HIDDEN_GRACE_MS = 60_000;
export const RECONNECT_MS = 30_000;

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
// between were not delivered: the caller should fetch what it missed. It returns a
// function that closes the stream and stops watching the page.
export function streamWhileVisible(
  url: string,
  attach: (source: EventSource, resumed: boolean) => void,
  env: Env = browser(),
): () => void {
  const visible = () => env.document.visibilityState !== "hidden";
  let source: EventSource | undefined;
  let opened = false;
  let closing: unknown;
  let reopen: unknown;

  const clear = (id: unknown) => {
    if (id !== undefined) env.clearTimeout(id);
    return undefined;
  };
  const close = () => {
    source?.close();
    source = undefined;
  };

  const open = () => {
    closing = clear(closing);
    if (source || reopen !== undefined || !visible()) return;
    const current = new env.EventSource(url);
    source = current;
    current.addEventListener("error", () => {
      if (source !== current || current.readyState !== CLOSED) return;
      close();
      reopen = env.setTimeout(() => {
        reopen = undefined;
        open();
      }, RECONNECT_MS);
    });
    attach(current, opened);
    opened = true;
  };

  const changed = () => {
    if (visible()) return open();
    if (source && closing === undefined)
      closing = env.setTimeout(() => {
        closing = undefined;
        close();
      }, HIDDEN_GRACE_MS);
  };

  env.document.addEventListener("visibilitychange", changed);
  open();
  return () => {
    env.document.removeEventListener("visibilitychange", changed);
    closing = clear(closing);
    reopen = clear(reopen);
    close();
  };
}
