import type { Schemas } from "./api/client";

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

// The time left as a clock: "59:12", "1:05:09", or "2 days 3 hours" when it is far off.
export function countdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  if (hours >= 24)
    return `${plural(Math.floor(hours / 24), "day")} ${plural(hours % 24, "hour")}`;
  const two = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = two(seconds % 60);
  return hours ? `${hours}:${two(minutes)}:${rest}` : `${two(minutes)}:${rest}`;
}

// A length of time the way a person would say it, to the minute.
export function duration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  return [
    hours && plural(hours, "hour"),
    minutes % 60 && plural(minutes % 60, "minute"),
  ]
    .filter(Boolean)
    .join(" ");
}

// Where maintenance stands at `now`. The end is an estimate: an administrator reopens
// Trybe, so once it has passed nothing is promised.
export function maintenanceState(
  maintenance: Schemas["Maintenance"],
  now: number,
) {
  const starts = Date.parse(maintenance.starts_at);
  const ends = Date.parse(maintenance.ends_at);
  return {
    started: now >= starts,
    startsIn: countdown(starts - now),
    lasts: duration(ends - starts),
    backIn: ends > now ? duration(ends - now) : undefined,
  };
}
