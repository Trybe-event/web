"use client";

import { ReasonAction } from "@/components/admin/reason-action";
import { api, type Schemas } from "@/lib/api/client";

const CONSEQUENCE = {
  suspend: {
    attendee: "They lose access now and leave every event they joined.",
    organizer:
      "They lose access now. Their events stay up, and attendees can still use them.",
  },
  restore: {
    attendee:
      "They get access back. Past events count as attended again, and they can join upcoming ones again.",
    organizer: "They get access to their account and events back.",
  },
};

// AccountAction suspends an active account or restores a suspended one.
export function AccountAction({ user }: { user: Schemas["AdminUser"] }) {
  const action = user.status === "suspended" ? "restore" : "suspend";
  const label = action === "suspend" ? "Suspend" : "Restore";
  return (
    <ReasonAction
      label={label}
      title={`${label} ${user.full_name}?`}
      description={CONSEQUENCE[action][user.type]}
      hint="Kept in the record of decisions. Only admins see it."
      danger={action === "suspend"}
      send={(reason) =>
        api.POST("/admin/users/{accountId}/actions", {
          params: { path: { accountId: user.id } },
          body: { action, reason },
        })
      }
    />
  );
}
