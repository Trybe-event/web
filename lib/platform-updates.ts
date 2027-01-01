import "server-only";

import { serverApi } from "./api/server";

// What Trybe told people like the caller, newest first; undefined when it can't be loaded.
export async function loadUpdates() {
  const result = await (
    await serverApi()
  )
    .GET("/platform/updates", { signal: AbortSignal.timeout(8000) })
    .catch(() => undefined);
  return result?.data?.items;
}
