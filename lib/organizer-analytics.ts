// Figures for the organizer's analytics across events. Kept apart from React so they
// are testable. Every total is a sum of the per-event rows the page also shows.

export type EventTotals = {
  id: string;
  name: string;
  status: string;
  category: string | null;
  starts_at: string | null;
  checkin_enabled: boolean;
  registered: number;
  admitted: number;
  checked_in: number;
  connections: number;
};

export type Attendees = {
  unique: number;
  one_event: number;
  two_events: number;
  three_plus_events: number;
};

// came is who an event's connections are shared between: people checked in where
// check-in was used, otherwise everyone admitted (the same rule as the event's own page).
export function came(e: EventTotals): number {
  return e.checkin_enabled && e.checked_in > 0 ? e.checked_in : e.admitted;
}

// perPerson is connections made per person who came, or null with nobody.
export function perPerson(connections: number, people: number): number | null {
  return people > 0 ? connections / people : null;
}

export function ratio(value: number | null): string {
  return value == null ? "–" : value.toFixed(1);
}

export function totals(events: EventTotals[]) {
  const sum = (pick: (e: EventTotals) => number, list = events) =>
    list.reduce((total, e) => total + pick(e), 0);
  const scanned = events.filter((e) => e.checkin_enabled);
  const scannedAdmitted = sum((e) => e.admitted, scanned);
  const people = sum(came);
  const connections = sum((e) => e.connections);
  return {
    events: events.length,
    ended: events.filter((e) => e.status === "ended").length,
    registered: sum((e) => e.registered),
    admitted: sum((e) => e.admitted),
    // Check-in rate only counts events where check-in was turned on.
    checkinEvents: scanned.length,
    checkedIn: sum((e) => e.checked_in, scanned),
    checkinRate:
      scannedAdmitted > 0
        ? sum((e) => e.checked_in, scanned) / scannedAdmitted
        : null,
    people,
    connections,
    perPerson: perPerson(connections, people),
  };
}

export type CategoryRow = {
  category: string;
  events: number;
  admitted: number;
  people: number;
  connections: number;
  perPerson: number | null;
};

// byCategory groups events by category, best first: most connections per person who
// came, then most people admitted. Events without a category are grouped last.
export function byCategory(events: EventTotals[]): CategoryRow[] {
  const groups = new Map<string, CategoryRow>();
  for (const e of events) {
    const key = e.category ?? "";
    const row = groups.get(key) ?? {
      category: e.category ?? "No category",
      events: 0,
      admitted: 0,
      people: 0,
      connections: 0,
      perPerson: null,
    };
    row.events += 1;
    row.admitted += e.admitted;
    row.people += came(e);
    row.connections += e.connections;
    row.perPerson = perPerson(row.connections, row.people);
    groups.set(key, row);
  }
  const uncategorised = groups.get("");
  groups.delete("");
  const ranked = [...groups.values()].sort(
    (a, b) =>
      (b.perPerson ?? -1) - (a.perPerson ?? -1) || b.admitted - a.admitted,
  );
  return uncategorised ? [...ranked, uncategorised] : ranked;
}

export function returning(a: Attendees): number {
  return a.two_events + a.three_plus_events;
}

function n(value: number) {
  return value.toLocaleString("en");
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${n(count)} ${count === 1 ? one : many}`;
}

// summary is the page's opening sentence, in plain words.
export function summary(events: EventTotals[], attendees: Attendees): string {
  if (events.length === 0)
    return "Publish an event to see your figures across events here.";
  const t = totals(events);
  let text = `Across ${plural(t.events, "event")}, ${plural(t.admitted, "registration")} ${t.admitted === 1 ? "was" : "were"} admitted.`;
  if (t.checkinRate != null)
    text += ` At ${t.checkinEvents === 1 ? "the event" : "events"} with check-in on, ${percentText(t.checkinRate)} of admitted people checked in.`;
  text += ` People made ${plural(t.connections, "connection")}${t.perPerson != null && t.connections > 0 ? `, ${ratio(t.perPerson)} for each person who came` : ""}.`;
  const back = returning(attendees);
  if (attendees.unique > 0)
    text +=
      back > 0
        ? ` ${plural(back, "person", "people")} of ${n(attendees.unique)} came to more than one of your events.`
        : ` None of your ${plural(attendees.unique, "attendee")} has come to a second event yet.`;
  return text;
}

function percentText(rate: number) {
  return `${Math.round(rate * 100)}%`;
}
