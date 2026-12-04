import type { Metadata } from "next";

import { ActivityLog } from "@/components/activity/activity-log";
import { requireAdministrator } from "@/lib/admin";

export const metadata: Metadata = { title: "Activity" };

export default async function AdminActivityPage() {
  if (!(await requireAdministrator())) return null;
  return (
    <section className="space-y-4 py-6" aria-labelledby="activity-heading">
      <h1 id="activity-heading" className="font-display text-3xl font-bold">
        Activity
      </h1>
      <ActivityLog viewer="admin" />
    </section>
  );
}
