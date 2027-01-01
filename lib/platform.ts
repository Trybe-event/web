import "server-only";

import type { Schemas } from "./api/client";
import { apiBaseUrl, proxyHeaders } from "./api/server";

export const PLATFORM_TAG = "platform";

// What every page may need: the banner, maintenance, whether sign-ups are open and the event
// categories. Cached, and refreshed at once when an administrator saves the settings
// here. If the API can't be reached, nothing is announced or paused; the API still
// refuses what it must.
export async function loadPlatform(): Promise<Schemas["Platform"]> {
  try {
    const response = await fetch(`${apiBaseUrl()}/platform`, {
      headers: proxyHeaders(),
      next: { revalidate: 60, tags: [PLATFORM_TAG] },
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) return await response.json();
  } catch {}
  return {
    banner: null,
    signups_open: true,
    categories: [],
    maintenance: null,
  };
}
