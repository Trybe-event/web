"use server";

import { revalidatePath } from "next/cache";

import { errorMessage, fieldErrors } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { serverApi } from "@/lib/api/server";

const failed = (error: unknown) =>
  Object.values(fieldErrors(error))[0] ??
  errorMessage(error, "That wasn't saved. Try again.");

// Both return what went wrong, or nothing. The API checks that the caller is an
// administrator who passed two-step.
export async function postUpdate(
  body: paths["/admin/updates"]["post"]["requestBody"]["content"]["application/json"],
): Promise<string | undefined> {
  const result = await (
    await serverApi()
  )
    .POST("/admin/updates", { body, signal: AbortSignal.timeout(8000) })
    .catch(() => undefined);
  if (!result?.response.ok) return failed(result?.error);
  revalidatePath("/admin/updates");
}

export async function removeUpdate(
  updateId: string,
): Promise<string | undefined> {
  const result = await (
    await serverApi()
  )
    .DELETE("/admin/updates/{updateId}", {
      params: { path: { updateId } },
      signal: AbortSignal.timeout(8000),
    })
    .catch(() => undefined);
  if (!result?.response.ok) return failed(result?.error);
  revalidatePath("/admin/updates");
}
