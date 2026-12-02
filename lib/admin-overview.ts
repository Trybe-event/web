import type { Change } from "./event-analytics";

// monthChange is the note under an admin overview figure: what happened in the last 30
// days, green when more than the 30 days before, red when fewer.
export function monthChange(c: {
  total: number;
  last_30_days: number;
  previous_30_days: number;
}): Change {
  if (c.total === 0) return { direction: "flat", text: "None yet" };
  if (c.last_30_days === 0)
    return { direction: "flat", text: "None this month" };
  return {
    direction:
      c.last_30_days > c.previous_30_days
        ? "up"
        : c.last_30_days < c.previous_30_days
          ? "down"
          : "flat",
    text: `+${c.last_30_days.toLocaleString("en")} this month`,
  };
}
