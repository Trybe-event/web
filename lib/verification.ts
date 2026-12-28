import type { Schemas } from "./api/client";

type Verification = Schemas["OrganizerVerification"];

export const BUSINESS_TYPES: Record<Verification["business_type"], string> = {
  registered: "Registered business",
  individual: "Individual",
};

export const VERIFICATION_LABELS: Record<Verification["status"], string> = {
  pending: "Waiting for verification",
  approved: "Verified",
  declined: "Not verified",
};
