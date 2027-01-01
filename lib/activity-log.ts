import type { Schemas } from "./api/client";

export type ActivityEntry = Schemas["ActivityEntry"];
export type ActivityTag = Schemas["ActivityTag"];
export type LogViewer = "admin" | "organizer" | "attendee";

export const TAG_LABELS: Record<ActivityTag, string> = {
  auth: "Sign-ins",
  activity: "Actions",
  navigation: "Pages",
  system: "System",
  admin: "Admin",
};

// The tags each viewer can filter by: attendees have no system or admin rows.
export const VIEWER_TAGS: Record<LogViewer, ActivityTag[]> = {
  admin: ["auth", "activity", "navigation", "system", "admin"],
  organizer: ["auth", "activity", "system"],
  attendee: ["auth", "activity", "navigation"],
};

export const EMAIL_KINDS: Record<string, string> &
  Record<Schemas["SwitchableEmail"], string> = {
  welcome: "Welcome",
  registration: "Registration",
  entry_pass: "Entry pass",
  event_created: "Event created",
  event_started: "Event started",
  event_ending: "Event ending",
  end_reminder: "End reminder",
  event_auto_ended: "Event ended by Trybe",
  organizer_summary: "Organizer summary",
  attendee_summary: "Attendee summary",
  event_report: "Event report",
  team_invite: "Team invitation",
};

function text(detail: Record<string, unknown>, key: string): string {
  const value = detail[key];
  return typeof value === "string" ? value : "";
}

// settingsChange says what an administrator changed, in the order of the settings page.
function settingsChange(d: Record<string, unknown>): string {
  const list = (key: string, names?: Record<string, string>) =>
    Array.isArray(d[key])
      ? d[key].map((item) => names?.[String(item)] ?? String(item)).join(", ")
      : "";
  const parts = [
    typeof d.banner === "string" &&
      (d.banner ? `Banner: ${d.banner}` : "Took the banner down"),
    typeof d.signups_open === "boolean" &&
      (d.signups_open ? "Opened sign-ups" : "Paused sign-ups"),
    list("categories_added") && `Added ${list("categories_added")}`,
    list("categories_removed") && `Removed ${list("categories_removed")}`,
    list("emails_off") && `Emails off: ${list("emails_off", EMAIL_KINDS)}`,
    list("emails_on") && `Emails on: ${list("emails_on", EMAIL_KINDS)}`,
  ];
  return parts.filter(Boolean).join(" · ");
}

// describe turns a log entry into one short line and an optional detail line.
export function describe(entry: ActivityEntry): {
  title: string;
  meta?: string;
} {
  const d = (entry.detail ?? {}) as Record<string, unknown>;
  // A deleted event keeps its log rows for 90 days but loses its name.
  const event =
    entry.event_name ?? (entry.event_id ? "a deleted event" : "an event");
  const place = [text(d, "city"), text(d, "country")]
    .filter(Boolean)
    .join(", ");
  const device = [text(d, "browser"), text(d, "device")]
    .filter(Boolean)
    .join(" on ");
  const session = [device, place].filter(Boolean).join(" · ");
  const impersonated = d.impersonated === true ? " (impersonated)" : "";
  const role = text(d, "role") === "admin" ? "an admin" : "a viewer";
  const email = EMAIL_KINDS[text(d, "kind")] ?? "An";
  switch (entry.action) {
    case "session.signed_in":
      return { title: `Signed in${impersonated}`, meta: session || undefined };
    case "session.signed_out":
      return { title: "Signed out", meta: session || undefined };
    case "session.revoked":
      return { title: "Session ended remotely", meta: session || undefined };
    case "page.visit":
      return { title: `Opened ${text(d, "path")}` };
    case "membership.active":
      return { title: `Joined ${event}` };
    case "membership.left":
      return { title: `Left ${event}` };
    case "membership.pending":
      return { title: `Asked to join ${event}` };
    case "membership.waitlisted":
      return { title: `Joined the waitlist for ${event}` };
    case "event.checked_in":
      return text(d, "scanner")
        ? {
            title: `Checked someone in at ${event}`,
            meta: `Helper link: ${text(d, "scanner")}`,
          }
        : { title: `Checked in at ${event}` };
    case "event.published":
      return { title: `Published ${event}` };
    case "event.ended":
      return { title: `Ended ${event}` };
    case "event.auto_ended":
      return { title: `${event} ended on schedule` };
    case "event.draft_deleted":
      return { title: "Deleted a draft event" };
    case "event.networking_window_set":
      return { title: `Set networking times for ${event}` };
    case "account.updated":
      return { title: "Updated account details" };
    case "admin.created":
      return { title: "Administrator account created" };
    case "admin.two_step_enrolled":
      return { title: "Turned on two-step verification" };
    case "admin.two_step_enroll_opened":
      return { title: "Two-step setup window opened" };
    case "admin.dismiss":
      return { title: "Dismissed a report", meta: text(d, "reason") };
    case "admin.warn":
      return { title: "Recorded a warning", meta: text(d, "reason") };
    case "admin.remove_membership":
      return {
        title: "Removed someone from an event",
        meta: text(d, "reason"),
      };
    case "admin.suspend":
      return { title: "Suspended an account", meta: text(d, "reason") };
    case "admin.restore":
      return { title: "Restored an account", meta: text(d, "reason") };
    case "admin.verify":
      return { title: "Verified an organizer", meta: text(d, "reason") };
    case "admin.decline_verification":
      return {
        title: "Declined an organizer's verification",
        meta: text(d, "reason"),
      };
    case "admin.withdraw_verification":
      return {
        title: "Withdrew an organizer's verification",
        meta: text(d, "reason"),
      };
    case "team.invited":
      return { title: `Invited ${role} to the team` };
    case "team.joined":
      return { title: `Joined the team as ${role}` };
    case "team.role_changed":
      return { title: `Made a teammate ${role}` };
    case "team.removed":
      return { title: "Removed a teammate" };
    case "verification.submitted":
      return { title: "Sent business details for verification" };
    case "admin.take_down":
      return { title: `Trybe took down ${event}`, meta: text(d, "reason") };
    case "admin.put_back":
      return { title: `Trybe put back ${event}`, meta: text(d, "reason") };
    case "admin.feature":
      return { title: `Trybe featured ${event}` };
    case "admin.unfeature":
      return { title: `Trybe stopped featuring ${event}` };
    case "admin.settings_changed":
      return { title: "Changed platform settings", meta: settingsChange(d) };
    case "admin.maintenance_planned":
      return { title: "Planned maintenance", meta: text(d, "message") };
    case "admin.maintenance_ended":
      return {
        title: d.started ? "Reopened Trybe" : "Cancelled planned maintenance",
      };
    case "admin.update_posted":
      return {
        title: `Posted an update to ${text(d, "audience")}`,
        meta: text(d, "title"),
      };
    case "admin.update_removed":
      return { title: "Removed an update", meta: text(d, "title") };
    case "admin.two_step_reset":
      return { title: "Two-step verification reset" };
    case "system.error":
      return {
        title: `Server error on ${text(d, "method")} ${text(d, "route")}`,
        meta: `Status ${String(d.status ?? "")} · request ${text(d, "request_id")}`,
      };
    case "system.job_failed":
      return {
        title: `Background job ${text(d, "job")} failed`,
        meta: text(d, "error"),
      };
    case "system.report_failed":
      return {
        title: `Report for ${event} failed`,
        meta: "Gave up after 3 tries",
      };
    case "system.report_retrying":
      return { title: `Report for ${event} failed`, meta: "Trying again" };
    case "system.report_recovered":
      return {
        title: `Report for ${event} ready`,
        meta: "Built after a retry",
      };
    case "system.email_failed":
      return {
        title: `${email} email not sent`,
        meta: `Marked ${text(d, "state")}`,
      };
    case "system.email_retrying":
      return { title: `${email} email failed`, meta: "Trying again" };
    case "system.email_recovered":
      return { title: `${email} email sent`, meta: "Delivered after a retry" };
    case "registration.approve":
      return { title: `Approved a registration for ${event}` };
    case "registration.reject":
      return { title: `Declined a registration for ${event}` };
  }
  return { title: entry.action };
}
