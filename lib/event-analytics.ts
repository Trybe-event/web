// Labels, definitions and the CSV for the event analytics page and report. Kept apart
// from React so they are testable. Every figure says what it counts.

type Analytics = {
  registrations: { by_status: Record<string, number>; total: number };
  checkin: {
    enabled: boolean;
    admitted: number;
    checked_in: number;
    not_checked_in: number;
    rate: number | null;
    days: { day: string; checked_in: number }[];
    arrivals: { day: string; hour: number; checked_in: number }[];
  };
  sessions: { title: string; starts_at: string; bookmarks: number }[];
  networking: {
    requests_sent: number;
    requests_accepted: number;
    connections: number;
    conversations: number;
  };
  engagement: {
    questions_asked: number;
    questions_answered: number;
    announcements: number;
    announcement_reach: number;
  };
  questions: {
    label: string;
    kind: string;
    answered: number;
    choices: { choice: string; people: number }[];
  }[];
};

export const STATUS_ROWS = [
  ["active", "Admitted", "Registered and let in (approved, or automatic)"],
  [
    "pending",
    "Waiting for review",
    "Registered; you have not approved or rejected them",
  ],
  ["waitlisted", "Waitlisted", "Registered while the event was full"],
  ["rejected", "Rejected", "Registrations you turned away"],
  ["left", "Left", "Registered, then left the event themselves"],
  ["removed", "Removed", "Removed from the event"],
] as const;

// percent shows a 0..1 rate as a whole percentage, or a dash when there is none.
export function percent(rate: number | null | undefined): string {
  if (rate == null || Number.isNaN(rate)) return "–";
  return `${Math.round(rate * 100)}%`;
}

// hoursFor lists all 24 hours of one day, with zero where nobody arrived, so the
// chart's time axis never skips an hour.
export function hoursFor(
  arrivals: { day: string; hour: number; checked_in: number }[],
  day: string,
): { hour: number; checked_in: number }[] {
  const byHour = new Map(
    arrivals.filter((a) => a.day === day).map((a) => [a.hour, a.checked_in]),
  );
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    checked_in: byHour.get(hour) ?? 0,
  }));
}

// busiestHour is the hour with most arrivals on a day, or null with none.
export function busiestHour(hours: { hour: number; checked_in: number }[]) {
  const top = hours.reduce(
    (best, h) => (h.checked_in > best.checked_in ? h : best),
    { hour: -1, checked_in: 0 },
  );
  return top.checked_in > 0 ? top : null;
}

export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function cell(value: string | number): string {
  const text = String(value);
  // Quote everything and stop spreadsheets running names as formulas.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

// analyticsCsv is the organizer's export: one section per table, each row "section,
// measure, value" so it opens cleanly in any spreadsheet.
export function analyticsCsv(a: Analytics, eventName: string): string {
  const rows: (string | number)[][] = [["Section", "Measure", "Value"]];
  rows.push(["Event", "Name", eventName]);
  for (const [key, label] of STATUS_ROWS)
    rows.push(["Registrations", label, a.registrations.by_status[key] ?? 0]);
  rows.push(["Registrations", "All registrations", a.registrations.total]);
  if (a.checkin.enabled) {
    rows.push(["Check-in", "Admitted", a.checkin.admitted]);
    rows.push(["Check-in", "Checked in at least once", a.checkin.checked_in]);
    rows.push(["Check-in", "Not checked in", a.checkin.not_checked_in]);
    rows.push(["Check-in", "Check-in rate", percent(a.checkin.rate)]);
    for (const d of a.checkin.days)
      rows.push(["Check-in by day", d.day, d.checked_in]);
    for (const h of a.checkin.arrivals)
      rows.push([
        "Arrivals by hour",
        `${h.day} ${hourLabel(h.hour)}`,
        h.checked_in,
      ]);
  }
  for (const s of a.sessions)
    rows.push(["Saved to My agenda", s.title, s.bookmarks]);
  rows.push([
    "Networking",
    "Connection requests sent",
    a.networking.requests_sent,
  ]);
  rows.push([
    "Networking",
    "Requests accepted",
    a.networking.requests_accepted,
  ]);
  rows.push(["Networking", "Connections made", a.networking.connections]);
  rows.push([
    "Networking",
    "Conversations started",
    a.networking.conversations,
  ]);
  rows.push(["Engagement", "Questions asked", a.engagement.questions_asked]);
  rows.push([
    "Engagement",
    "Questions answered",
    a.engagement.questions_answered,
  ]);
  rows.push(["Engagement", "Announcements", a.engagement.announcements]);
  rows.push([
    "Engagement",
    "People reached by announcements",
    a.engagement.announcement_reach,
  ]);
  for (const q of a.questions) {
    rows.push([`Question: ${q.label}`, "Answered", q.answered]);
    for (const c of q.choices)
      rows.push([`Question: ${q.label}`, c.choice, c.people]);
  }
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

// clockLabel shows an hour like the event's local clock: "8 AM", "12 PM".
export function clockLabel(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${hour < 12 ? "AM" : "PM"}`;
}

// shortDay shows a date as "28 Nov".
export function shortDay(day: string): string {
  const [y = 1970, m = 1, d = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function addDays(day: string, n: number): string {
  const [y = 1970, m = 1, d = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// timeline fills the days with no registrations, so the chart is a real time axis:
// the last 7 or 30 days for those ranges, otherwise from the first registration to
// today, always at least a week and at most the last 60 days.
export function timeline(
  byDay: { day: string; registrations: number }[],
  range: string,
  today: string,
): { day: string; registrations: number }[] {
  const counts = new Map(byDay.map((d) => [d.day, d.registrations]));
  const last = byDay.reduce((max, d) => (d.day > max ? d.day : max), today);
  const length =
    range === "7d"
      ? 7
      : range === "30d"
        ? 30
        : Math.min(60, Math.max(7, spanDays(byDay[0]?.day ?? last, last) + 1));
  return Array.from({ length }, (_, i) => {
    const day = addDays(last, i - length + 1);
    return { day, registrations: counts.get(day) ?? 0 };
  });
}

function spanDays(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

// todayIn is today's date in an IANA time zone, falling back to UTC.
export function todayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

// runningTotal is how many registrations there were by the end of each day of the
// timeline. Registrations from before the range are counted in from the start, so the
// last point always equals the total.
export function runningTotal(
  byDay: { day: string; registrations: number }[],
  total: number,
  range: string,
  today: string,
): { day: string; total: number }[] {
  const days = timeline(byDay, range, today);
  let running = total - days.reduce((sum, d) => sum + d.registrations, 0);
  return days.map((d) => {
    running += d.registrations;
    return { day: d.day, total: running };
  });
}

// journey is each step as a share of everyone who registered, and the biggest loss
// between two steps.
export function journey(
  funnel: {
    registered: number;
    admitted: number;
    checked_in: number;
    connected: number;
  },
  checkinEnabled: boolean,
) {
  const rows = [
    { label: "Registered", value: funnel.registered },
    { label: "Admitted", value: funnel.admitted },
    ...(checkinEnabled
      ? [{ label: "Checked in", value: funnel.checked_in }]
      : []),
    { label: "Made a connection", value: funnel.connected },
  ].map((row) => ({
    ...row,
    share: funnel.registered
      ? Math.round((row.value / funnel.registered) * 100)
      : 0,
  }));
  let loss: { label: string; lost: number } | null = null;
  rows.forEach((row, i) => {
    const before = rows[i - 1];
    if (!before) return;
    const lost = before.value - row.value;
    if (lost > 0 && (!loss || lost > loss.lost))
      loss = { label: row.label, lost };
  });
  return { rows, loss: loss as { label: string; lost: number } | null };
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
}

// summary is the plain-language sentence at the top of the page.
export function summary(
  a: {
    range: string;
    activity: { registrations: number };
    registrations: { total: number; by_status: Record<string, number> };
    checkin: {
      enabled: boolean;
      checked_in: number;
      rate: number | null;
      arrivals: { day: string; hour: number; checked_in: number }[];
    };
  },
  eventName: string,
  capacity: number | null | undefined,
): string {
  const admitted = a.registrations.by_status.active ?? 0;
  const parts = [
    `${eventName} has ${plural(a.registrations.total, "registration")}`,
  ];
  if (a.range !== "all" && a.activity.registrations > 0)
    parts[0] += `, ${a.activity.registrations.toLocaleString("en")} of them in the last ${a.range === "7d" ? "7" : "30"} days`;
  parts[0] += ".";
  parts.push(
    capacity
      ? `${admitted.toLocaleString("en")} ${admitted === 1 ? "is" : "are"} admitted, ${Math.round((admitted / capacity) * 100)}% of the ${capacity.toLocaleString("en")} places.`
      : `${admitted.toLocaleString("en")} ${admitted === 1 ? "is" : "are"} admitted.`,
  );
  if (a.checkin.enabled && a.checkin.checked_in > 0) {
    const peak = a.checkin.arrivals.reduce(
      (best, h) => (h.checked_in > best.checked_in ? h : best),
      { day: "", hour: -1, checked_in: 0 },
    );
    parts.push(
      `${a.checkin.checked_in.toLocaleString("en")} checked in (${percent(a.checkin.rate)} of admitted)${peak.checked_in ? `, busiest at ${clockLabel(peak.hour)} on ${shortDay(peak.day)}` : ""}.`,
    );
  }
  return parts.join(" ");
}

// Change is the note under a headline figure: up (green), down (red) or flat (grey),
// such as "+1 this month" or "Same as last event".
export type Change = { direction: "up" | "down" | "flat"; text: string };

function minusDays(day: string, days: number): string {
  const [y = 1970, m = 1, d = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

// eventChanges gives each headline figure on an event's analytics page its note. With
// a 7 or 30 day range, new activity is compared with the same length of time before;
// for all time, registrations look at the last 7 days of the event's own calendar.
export function eventChanges(input: {
  range: string;
  activity: { registrations: number; connections: number };
  previous: { registrations: number; connections: number } | null;
  byDay: { day: string; registrations: number }[];
  today: string;
  registered: number;
  admitted: number;
  capacity?: number | null;
  checkedIn: number;
  notCheckedIn: number;
  questionsAsked: number;
  questionsAnswered: number;
  connections: number;
  people: number;
}) {
  const i = input;
  const days = i.range === "7d" ? 7 : 30;
  const compared = (now: number, before: number): Change => {
    if (now === 0) return { direction: "flat", text: `None in ${days} days` };
    return {
      direction: now > before ? "up" : now < before ? "down" : "flat",
      text: `+${now.toLocaleString("en")} in ${days} days`,
    };
  };
  const weekStart = minusDays(i.today, 6);
  const thisWeek = i.byDay
    .filter((d) => d.day >= weekStart && d.day <= i.today)
    .reduce((sum, d) => sum + d.registrations, 0);
  const unanswered = i.questionsAsked - i.questionsAnswered;
  return {
    registered: i.previous
      ? compared(i.activity.registrations, i.previous.registrations)
      : thisWeek > 0
        ? ({ direction: "up", text: `+${thisWeek} this week` } as Change)
        : ({ direction: "flat", text: "None this week" } as Change),
    admitted: i.capacity
      ? i.admitted >= i.capacity
        ? ({ direction: "up", text: "Full" } as Change)
        : ({
            direction: "flat",
            text: `${(i.capacity - i.admitted).toLocaleString("en")} places left`,
          } as Change)
      : ({
          direction: "flat",
          text: `of ${i.registered.toLocaleString("en")} registered`,
        } as Change),
    showedUp:
      i.notCheckedIn === 0 && i.checkedIn > 0
        ? ({ direction: "up", text: "Everyone came" } as Change)
        : ({
            direction: "flat",
            text: `${i.notCheckedIn.toLocaleString("en")} not yet`,
          } as Change),
    questions:
      i.questionsAsked === 0
        ? ({ direction: "flat", text: "None yet" } as Change)
        : unanswered > 0
          ? ({ direction: "down", text: `${unanswered} waiting` } as Change)
          : ({ direction: "up", text: "All answered" } as Change),
    connections: i.previous
      ? compared(i.activity.connections, i.previous.connections)
      : i.connections === 0 || i.people === 0
        ? ({ direction: "flat", text: "None yet" } as Change)
        : ({
            direction: "flat",
            text: `${(i.connections / i.people).toFixed(1)} per person`,
          } as Change),
  };
}
