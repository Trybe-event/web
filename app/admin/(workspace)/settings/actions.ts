"use server";

import { updateTag } from "next/cache";

import { errorMessage, fieldErrors } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { serverApi } from "@/lib/api/server";
import { PLATFORM_TAG } from "@/lib/platform";

export type SettingsChange =
  paths["/admin/settings"]["patch"]["requestBody"]["content"]["application/json"];

// Each of these returns what went wrong, or nothing. The API checks that the caller is an
// administrator who passed two-step. They run on the server so the next page anyone loads
// has the change; pages already open hear of it from the API.
async function saved(
  send: (
    api: Awaited<ReturnType<typeof serverApi>>,
    signal: AbortSignal,
  ) => Promise<{ data?: unknown; error?: unknown }>,
): Promise<string | undefined> {
  const result = await send(await serverApi(), AbortSignal.timeout(8000)).catch(
    () => undefined,
  );
  if (result?.data) {
    updateTag(PLATFORM_TAG);
    return undefined;
  }
  return (
    Object.values(fieldErrors(result?.error))[0] ??
    errorMessage(result?.error, "Your change wasn't saved. Try again.")
  );
}

export async function saveSettings(change: SettingsChange) {
  return saved((api, signal) =>
    api.PATCH("/admin/settings", { body: change, signal }),
  );
}

export async function planMaintenance(
  body: paths["/admin/maintenance"]["post"]["requestBody"]["content"]["application/json"],
) {
  return saved((api, signal) =>
    api.POST("/admin/maintenance", { body, signal }),
  );
}

// Reopens Trybe, or cancels maintenance that has not started.
export async function endMaintenance() {
  return saved((api, signal) => api.DELETE("/admin/maintenance", { signal }));
}
