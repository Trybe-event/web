"use server";

import { updateTag } from "next/cache";

import { errorMessage, fieldErrors } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { serverApi } from "@/lib/api/server";
import { PLATFORM_TAG } from "@/lib/platform";

export type SettingsChange =
  paths["/admin/settings"]["patch"]["requestBody"]["content"]["application/json"];

// saveSettings returns what went wrong, or nothing. The API checks that the caller is an
// administrator who passed two-step. Runs on the server so the banner and sign-up pages
// change at once for everyone.
export async function saveSettings(
  change: SettingsChange,
): Promise<string | undefined> {
  const result = await (
    await serverApi()
  )
    .PATCH("/admin/settings", {
      body: change,
      signal: AbortSignal.timeout(8000),
    })
    .catch(() => undefined);
  if (result?.data) {
    updateTag(PLATFORM_TAG);
    return undefined;
  }
  return (
    Object.values(fieldErrors(result?.error))[0] ??
    errorMessage(result?.error, "Your change wasn't saved. Try again.")
  );
}
