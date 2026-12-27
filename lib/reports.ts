import type { Schemas } from "./api/client";

export type ReportReason = Schemas["ReportReason"];

export const REPORT_REASONS: Record<ReportReason, string> = {
  spam: "Spam",
  scam: "Scam or misleading",
  harassment: "Harassment",
  impersonation: "Impersonation",
  inappropriate: "Inappropriate content",
  other: "Something else",
};
