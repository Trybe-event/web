// Top-level paths that can never be event slugs, because the app or platform owns them.
// The API refuses to generate these slugs too (api#4).
export const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "organizer",
  "attendee",
  "account",
  "profile",
  "events",
  "event-artwork",
  "event-images",
  "terms",
  "privacy",
  "sign-in",
  "sign-up",
  "dev",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
]);

export const SLUG_PATTERN = /^[a-z0-9-]{3,80}$/;

export function isEventSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug) && !RESERVED_SLUGS.has(slug);
}

// The join flow carries an event slug as a query parameter: the sign-up and sign-in
// routes are Clerk's catch-all, so an extra path segment would collide with Clerk's
// own steps. parseEventParam ignores anything that isn't a real event slug.
export const EVENT_PARAM = "event";

export function parseEventParam(
  value: string | string[] | undefined,
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && isEventSlug(raw) ? raw : undefined;
}

export function withEventParam(path: string, slug?: string): string {
  if (!slug) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${EVENT_PARAM}=${encodeURIComponent(slug)}`;
}

// A team invitation is carried through the organizer sign-in and sign-up pages the same way.
export const TEAM_PARAM = "team";

export function parseTeamParam(
  value: string | string[] | undefined,
): string | undefined {
  return typeof value === "string" &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
    ? value
    : undefined;
}

export function withTeamParam(path: string, inviteId?: string): string {
  if (!inviteId) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${TEAM_PARAM}=${inviteId}`;
}

export const routes = {
  home: "/",
  eventLanding: (slug: string) => `/${slug}`,
  eventWorkspace: (slug: string) => `/events/${slug}`,
  attendeeHome: "/attendee",
  attendeeSignIn: "/attendee/sign-in",
  attendeeSignUp: "/attendee/sign-up",
  attendeeProfile: "/attendee/profile",
  organizerHome: "/organizer",
  organizerSignIn: "/organizer/sign-in",
  organizerSignUp: "/organizer/sign-up",
  accountSetup: "/account/setup",
  teamInvite: (inviteId: string) => `/team/${inviteId}`,
} as const;

// Turns what an attendee pastes or types (a code such as "7LQRD4", "/7lqrd4" or a
// full invitation URL) into an event slug, or null when it can't be one. Only the
// path is read, so a link from any Trybe origin works and nothing else is followed.
export function eventSlugFromInput(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  let path = value;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value) || value.includes("/")) {
    // A link pasted without its scheme ("trybe.events/7lqrd4") starts with a host.
    const withScheme =
      /^[a-z][a-z0-9+.-]*:\/\//i.test(value) || value.startsWith("/")
        ? value
        : /^[^/]+\.[^/]+\//.test(value)
          ? `https://${value}`
          : value;
    try {
      path = new URL(withScheme, "https://trybe.invalid").pathname;
    } catch {
      return null;
    }
  }
  const segments = path.split("/").filter(Boolean);
  const [segment] = segments;
  if (segments.length !== 1 || !segment) return null;
  const slug = segment.toLowerCase();
  return isEventSlug(slug) ? slug : null;
}
