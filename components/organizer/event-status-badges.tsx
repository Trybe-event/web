import { Badge } from "@/components/ui";
import { lifecycleStatuses, type EventStates } from "@/lib/event-lifecycle";
export function EventStatusBadges({ event }: { event: EventStates }) {
  return (
    <div className="flex flex-wrap gap-2" aria-label="Event lifecycle status">
      {lifecycleStatuses(event).map(({ label, value }) => (
        <Badge key={label}>
          {label}: {value}
        </Badge>
      ))}
    </div>
  );
}
