// The notification stream is held open only while someone can see the page. A tab
// left in the background closes its stream after HIDDEN_GRACE_MS (a quick switch to
// another tab keeps it), and opens a new one when it is shown again. Every stream
// costs an open connection through the web proxy and the API, so a forgotten tab
// should not hold one for hours.

export const HIDDEN_GRACE_MS = 60_000;

type Env = {
  document: Pick<
    Document,
    "visibilityState" | "addEventListener" | "removeEventListener"
  >;
  EventSource: new (url: string) => EventSource;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
};

// streamWhileVisible opens url as an EventSource and hands each new one to attach.
// resumed is true for a stream opened after an earlier one was closed, when events in
// between were not delivered: the caller should fetch what it missed. It returns a
// function that closes the stream and stops watching the page.
export function streamWhileVisible(
  url: string,
  attach: (source: EventSource, resumed: boolean) => void,
  env: Env = {
    document,
    EventSource,
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => window.clearTimeout(id as number),
  },
): () => void {
  let source: EventSource | undefined;
  let opened = false;
  let closing: unknown;

  const open = () => {
    if (closing !== undefined) {
      env.clearTimeout(closing);
      closing = undefined;
    }
    if (source || env.document.visibilityState === "hidden") return;
    source = new env.EventSource(url);
    attach(source, opened);
    opened = true;
  };
  const close = () => {
    source?.close();
    source = undefined;
  };
  const changed = () => {
    if (env.document.visibilityState !== "hidden") return open();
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
    if (closing !== undefined) env.clearTimeout(closing);
    close();
  };
}
