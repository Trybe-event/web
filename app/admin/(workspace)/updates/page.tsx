import type { Metadata } from "next";

import { PostUpdates } from "@/components/admin/post-updates";
import { requireAdministrator } from "@/lib/admin";
import { loadUpdates } from "@/lib/platform-updates";

export const metadata: Metadata = { title: "Updates" };

export default async function AdminUpdatesPage() {
  const updates = (await requireAdministrator())
    ? await loadUpdates()
    : undefined;
  return (
    <section
      className="max-w-2xl space-y-4 py-6"
      aria-labelledby="updates-heading"
    >
      <h1 id="updates-heading" className="font-display text-3xl font-bold">
        Updates
      </h1>
      <PostUpdates updates={updates} />
    </section>
  );
}
