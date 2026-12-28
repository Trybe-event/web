import { z } from "zod";

import type { Schemas } from "./api/client";

export const reportActionSchema = z.object({
  action: z.enum(
    ["dismiss", "warn", "remove_membership", "suspend", "take_down"],
    { error: "Choose an action." },
  ),
  reason: z
    .string()
    .trim()
    .min(1, "Explain the reason for this action.")
    .max(1000, "Keep the reason to 1,000 characters."),
});

export type ReportAction = z.infer<typeof reportActionSchema>["action"];

export const REPORT_ACTIONS: Record<
  ReportAction,
  { label: string; consequence: string }
> = {
  dismiss: {
    label: "Dismiss report",
    consequence:
      "Mark this report as dismissed. This does not reverse an earlier moderation action.",
  },
  warn: {
    label: "Record warning",
    consequence:
      "Record a warning in the moderation audit. This action does not send an email or notification.",
  },
  remove_membership: {
    label: "Remove event membership",
    consequence:
      "Remove the reported attendee from the event associated with this report. Other event memberships remain unchanged.",
  },
  suspend: {
    label: "Suspend attendee",
    consequence:
      "Suspend the reported attendee and remove their active event memberships. They will lose attendee access.",
  },
  take_down: {
    label: "Take the event down",
    consequence:
      "Its page stops opening, and registration, check-in, networking and emails stop. The organizer sees your reason. This answers every open report about the event.",
  },
};

export function actionsFor(type: Schemas["ReportTarget"]): ReportAction[] {
  return type === "event"
    ? ["dismiss", "take_down"]
    : ["dismiss", "warn", "remove_membership", "suspend"];
}

export const TARGET_LABELS: Record<Schemas["ReportTarget"], string> = {
  profile: "Person",
  message: "Message",
  event: "Event",
  conversation: "Conversation",
};

export const STATUS_LABELS: Record<Schemas["ReportStatus"], string> = {
  open: "Open",
  actioned: "Acted on",
  dismissed: "Dismissed",
};

// Past tense, for the record of decisions about an account or an event.
export const DECISION_LABELS: Record<
  | ReportAction
  | "restore"
  | "put_back"
  | "verify"
  | "decline_verification"
  | "withdraw_verification",
  string
> = {
  dismiss: "Dismissed a report",
  warn: "Recorded a warning",
  remove_membership: "Removed from an event",
  suspend: "Suspended",
  restore: "Restored",
  take_down: "Taken down",
  put_back: "Put back",
  verify: "Verified",
  decline_verification: "Verification declined",
  withdraw_verification: "Verification withdrawn",
};
