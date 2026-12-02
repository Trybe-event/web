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

// summary is the page's opening sentence.
export function summary(events: ActivityEvent[], totals: Totals): string {
  if (events.length === 0)
    return "Join an event and your timeline starts here.";
  const checkedIn = events.filter((e) => e.checked_in).length;
  let text = `You've joined ${plural(events.length, "event")}`;
  text += checkedIn ? ` and checked in at ${plural(checkedIn, "event")}.` : ".";
  if (totals.connections === 0)
    return `${text} You haven't connected with anyone yet. The attendee list at your next event is a good place to start.`;
  text += ` You're connected with ${plural(totals.connections, "person", "people")}`;
  text += totals.conversations
    ? `, and you've had ${plural(totals.conversations, "conversation")}.`
    : ", but you haven't started a conversation yet.";
  return text;
}
