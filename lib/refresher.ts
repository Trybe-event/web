// Turns a burst of live events into few requests. The first event loads at once; events
// during a load, or within gapMs of its start, share one load after it. Loads never
// overlap, so an older answer can't replace a newer one. Nothing loads without an event,
// except that a failed load is tried again RETRIES times.

export const RETRIES = 3;
// A request that never answers would hold back every later event.
const TIMEOUT_MS = 15_000;

type Clock = {
  now: () => number;
  setTimeout: (run: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
};

const browser: Clock = {
  now: () => performance.now(),
  setTimeout: (run, ms) => window.setTimeout(run, ms),
  clearTimeout: (id) => window.clearTimeout(id as number),
};

export function refresher(
  // Resolves to false when the load failed. The signal ends a request that hangs.
  load: (signal: AbortSignal) => Promise<boolean>,
  gapMs: number,
  clock: Clock = browser,
) {
  let started = -Infinity;
  let loading = false;
  let again: "soon" | "now" | undefined;
  let failures = 0;
  let timer: unknown;
  let stopped = false;

  const schedule = (ms: number) => {
    clock.clearTimeout(timer);
    if (ms <= 0) void run();
    else timer = clock.setTimeout(() => void run(), ms);
  };
  const afterGap = () => schedule(started + gapMs - clock.now());

  async function run() {
    started = clock.now();
    loading = true;
    const ok = await load(AbortSignal.timeout(TIMEOUT_MS)).catch(() => false);
    loading = false;
    if (stopped) return;
    failures = ok ? 0 : failures + 1;
    const next = again;
    again = undefined;
    if (next === "now") schedule(0);
    else if (next) afterGap();
    else if (!ok && failures <= RETRIES) schedule(gapMs * 2 ** failures);
  }

  return {
    // now skips the gap: for a person's own tap, or news that can't wait.
    refresh(now = false) {
      if (stopped) return;
      if (loading) again = now ? "now" : (again ?? "soon");
      else if (now) schedule(0);
      else afterGap();
    },
    stop() {
      stopped = true;
      clock.clearTimeout(timer);
    },
  };
}
