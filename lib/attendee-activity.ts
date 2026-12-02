import type { Change } from "./event-analytics";

// Words and states for the attendee's activity page. Kept apart from React so they are
// testable. Every figure is about the attendee's own events, connections and messages.

export type ActivityEvent = {
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  checkin_enabled: boolean;
  membership_status: string;
  checked_in: boolean;
  saved_sessions: number;
  connections: number;
  conversations: number;
  messages_sent: number;
};

export type Totals = {
  connections: number;
  conversations: number;
  messages_sent: number;
};

// Where the attendee stands with one event, for its label on the timeline.
export type EventState = "upcoming" | "checked_in" | "joined" | "left";

export function eventState(e: ActivityEvent, now: Date): EventState {
  if (e.membership_status === "left") return "left";
  if (e.checked_in) return "checked_in";
  if (
    e.status === "published" &&
    e.starts_at &&
    new Date(e.starts_at).getTime() > now.getTime()
  )
    return "upcoming";
  return "joined";
}

export const STATE_LABELS: Record<EventState, string> = {
  upcoming: "Upcoming",
  checked_in: "Checked in",
  joined: "Joined",
  left: "Left",
};

function plural(count: number, one: string, many = `${one}s`) {
  return `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
}

// eventFacts lists what happened at one event, leaving out what did not, such as
// "Saved 2 sessions", "Met 3 people", "2 conversations", "9 messages sent".
export function eventFacts(e: ActivityEvent): string[] {
  const facts: string[] = [];
  if (e.saved_sessions)
    facts.push(`Saved ${plural(e.saved_sessions, "session")}`);
  if (e.connections)
    facts.push(`Met ${plural(e.connections, "person", "people")}`);
  if (e.conversations) facts.push(plural(e.conversations, "conversation"));
  if (e.messages_sent) facts.push(`${plural(e.messages_sent, "message")} sent`);
  return facts;
}

const DAY = 24 * 60 * 60 * 1000;

function recent(count: number, total: number): Change {
  if (total === 0) return { direction: "flat", text: "None yet" };
  return count > 0
    ? { direction: "up", text: `+${count.toLocaleString("en")} this month` }
    : { direction: "flat", text: "None new this month" };
}

// tiles gives each headline figure on the Activity page its value and change note.
// "This month" is the last 30 days. Missed: an event with check-in that has ended
// without the attendee being checked in.
export function tiles(
  events: (ActivityEvent & { joined_at: string })[],
  totals: Totals & {
    last_30_days: { connections: number; conversations: number };
  },
  now: Date,
) {
  const since = now.getTime() - 30 * DAY;
  const joinedRecently = events.filter(
    (e) => new Date(e.joined_at).getTime() >= since,
  ).length;
  const checkedIn = events.filter((e) => e.checked_in).length;
  const missed = events.filter(
    (e) =>
      e.membership_status === "active" &&
      e.checkin_enabled &&
      !e.checked_in &&
      (e.status === "ended" ||
        (e.ends_at !== null && new Date(e.ends_at).getTime() < now.getTime())),
  ).length;
  return {
    events: recent(joinedRecently, events.length),
    checkedIn: {
      value: checkedIn,
      change:
        missed > 0
          ? ({ direction: "down", text: `Missed ${missed}` } as Change)
          : checkedIn > 0
            ? ({ direction: "up", text: "None missed" } as Change)
            : ({ direction: "flat", text: "None yet" } as Change),
    },
    connections: recent(totals.last_30_days.connections, totals.connections),
    conversations: recent(
      totals.last_30_days.conversations,
      totals.conversations,
    ),
  };
}
