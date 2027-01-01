"use client";

import { useEffect, useState } from "react";

// The time, moving every second while `ticking`. It starts from the server's clock so the
// first render matches. It asks no one for anything; it only moves the clock on screen.
export function useNow(initial: number, ticking: boolean): number {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick); // `initial` may be old when ticking starts later
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [ticking]);
  return now;
}
