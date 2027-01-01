import type { components } from "@/lib/api/schema";

type Notification = components["schemas"]["Notification"];

export type Workspace = "attendee" | "organizer" | "admin";

// Where a notification takes its reader. Attendee event notifications need the event's
// code, which the caller looks up from the attendee's own events; without it they open
// the events list instead of guessing a link. Organizer ones open the event's page in
// the organizer workspace by its id.
export function notificationHref(
  n: Pick<Notification, "kind" | "event_id" | "subject_id">,
  slugByEventId: Map<string, string>,
  workspace: Workspace,
): string {
  const managed = (page: string) =>
    n.event_id
      ? `/organizer/events/${encodeURIComponent(n.event_id)}${page}`
      : "/organizer";
  switch (n.kind) {
    case "organizer_update":
    case "question_answered": {
      const slug = n.event_id ? slugByEventId.get(n.event_id) : undefined;
      return slug ? `/events/${encodeURIComponent(slug)}/updates` : "/attendee";
    }
    case "registered": {
      const slug = n.event_id ? slugByEventId.get(n.event_id) : undefined;
      return slug ? `/events/${encodeURIComponent(slug)}` : "/attendee";
    }
    case "message":
      return n.subject_id
        ? `/attendee/inbox/${encodeURIComponent(n.subject_id)}`
        : "/attendee/inbox";
    case "connection_accepted":
      return "/attendee/connections";
    case "connection_request":
      return "/attendee/requests";
    case "registration_milestone":
    case "checkin_milestone":
      return managed("/attendance");
    case "event_taken_down":
    case "event_put_back":
      return managed("");
    case "question_asked":
      return managed("/engagement");
    case "platform_update":
      return `/${workspace}/updates${n.subject_id ? `#${encodeURIComponent(n.subject_id)}` : ""}`;
    case "verification_decided":
      return "/organizer/settings?section=verification";
    case "verification_submitted":
      return n.subject_id
        ? `/admin/users/${encodeURIComponent(n.subject_id)}`
        : "/admin/users?status=awaiting_verification";
    case "report_received":
      return n.subject_id
        ? `/admin/reports/${encodeURIComponent(n.subject_id)}`
        : "/admin/reports";
  }
  return "/";
}

// Notifications about an email Trybe sent, which may have landed in spam. Opening one
// explains how to move it to the inbox instead of navigating away.
export function aboutEmail(kind: Notification["kind"]): boolean {
  return kind === "welcome" || kind === "registered";
}

// Gmail opened on a search for Trybe's sender address, which Gmail searches in every
// folder, so the reader can open our email and choose "Report not spam".
export const TRYBE_SENDER = "Trybevent@gmail.com";
export const GMAIL_SEARCH_URL = `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(TRYBE_SENDER)}`;

// The number shown on the bell: nothing for none, "9+" past nine.
export function bellLabel(unread: number): string | null {
  if (unread <= 0) return null;
  return unread > 9 ? "9+" : String(unread);
}
