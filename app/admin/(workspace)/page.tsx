import type { Metadata } from "next";

import { Stat } from "@/components/organizer/analytics-charts";
import { Alert, Card } from "@/components/ui";
import { monthChange } from "@/lib/admin-overview";
import { serverApi } from "@/lib/api/server";

export const metadata: Metadata = { title: "Overview" };

function n(value: number) {
  return value.toLocaleString("en");
}

// The admin's platform totals (V2-2): counts only, each with this month's change. The
// layout above has already confirmed the administrator.
export default async function AdministratorOverview() {
  const { data } = await (
    await serverApi()
  )
    .GET("/admin/overview", { signal: AbortSignal.timeout(10000) })
    .catch(() => ({ data: undefined }));
  if (!data) return <Alert>The overview could not be loaded. Try again.</Alert>;
  const { users, events } = data;
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Overview</h1>
        <p className="text-sm text-muted">
          Platform totals. Counts only. &quot;This month&quot; is the last 30
          days.
        </p>
      </header>
      <section
        aria-label="Platform totals"
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
      >
        <Stat
          label="Users"
          info={`${n(users.attendees)} attendees, ${n(users.organizers)} organizers, ${n(users.admins)} admins. Change: new sign-ups.`}
          value={n(users.attendees + users.organizers)}
          change={monthChange(users.new)}
        />
        <Stat
          label="Events"
          info={`${n(events.published)} published, ${n(events.ended)} ended, ${n(events.draft)} drafts. Change: newly published.`}
          value={n(events.published + events.ended)}
          change={monthChange(events.newly_published)}
        />
        <Stat
          label="Registrations"
          info="Registrations in any status"
          value={n(data.registrations.total)}
          change={monthChange(data.registrations)}
        />
        <Stat
          label="Checked in"
          info="Registrations checked in at least once. Change: check-ins, one per person per day."
          value={n(data.check_ins.total)}
          change={monthChange(data.check_ins)}
        />
        <Stat
          label="Connections"
          info="Current connections between attendees"
          value={n(data.connections.total)}
          change={monthChange(data.connections)}
        />
        <Stat
          label="Messages"
          info="Messages sent between connected attendees"
          value={n(data.messages.total)}
          change={monthChange(data.messages)}
        />
      </section>
      <Card className="flex flex-wrap gap-x-6 gap-y-1 p-4 text-sm">
        <span>
          <span className="text-muted">Attendees</span>{" "}
          <strong className="tabular-nums">{n(users.attendees)}</strong>
        </span>
        <span>
          <span className="text-muted">Organizers</span>{" "}
          <strong className="tabular-nums">{n(users.organizers)}</strong>
        </span>
        <span>
          <span className="text-muted">Published</span>{" "}
          <strong className="tabular-nums">{n(events.published)}</strong>
        </span>
        <span>
          <span className="text-muted">Ended</span>{" "}
          <strong className="tabular-nums">{n(events.ended)}</strong>
        </span>
        <span>
          <span className="text-muted">Drafts</span>{" "}
          <strong className="tabular-nums">{n(events.draft)}</strong>
        </span>
      </Card>
    </div>
  );
}
