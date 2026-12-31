import type { components } from "./api/schema";

export type TeamRole = components["schemas"]["TeamRole"];
/** A person's place in an organizer's business. */
export type OrganizerRole = NonNullable<
  components["schemas"]["Account"]["role"]
>;

export const ROLE_LABELS: Record<OrganizerRole, string> = {
  owner: "Business owner",
  admin: "Admin",
  viewer: "Viewer",
};

export const ROLE_HELP: Record<TeamRole, string> = {
  admin:
    "Creates and runs events, approves registrations and checks people in. Can't change the business, its verification or the team.",
  viewer:
    "Sees events, analytics and reports. Never sees attendee names or changes anything.",
};

const RANK: Record<OrganizerRole, number> = { viewer: 0, admin: 1, owner: 2 };

// The API decides what a role may do; this only chooses which pages and links to show.
export function hasRole(
  account: { role?: OrganizerRole },
  least: OrganizerRole,
): boolean {
  return account.role !== undefined && RANK[account.role] >= RANK[least];
}

// The token follows #, which browsers never send to a server, so it stays out of logs.
export function helperLink(origin: string, token: string): string {
  return `${origin}/check-in#${token}`;
}
