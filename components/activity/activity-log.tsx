"use client";

import {
  Activity,
  AlertTriangle,
  Compass,
  LogIn,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { Alert, Button, EmptyState } from "@/components/ui";
import { api } from "@/lib/api/client";
import {
  TAG_LABELS,
  VIEWER_TAGS,
  describe,
  type ActivityEntry,
  type ActivityTag,
  type LogViewer,
} from "@/lib/activity-log";
import { subscribeLive } from "@/lib/live-events";

const ICONS: Record<ActivityTag, LucideIcon> = {
  auth: LogIn,
  activity: Activity,
  navigation: Compass,
  system: AlertTriangle,
  admin: ShieldCheck,
};

type Page = { items: ActivityEntry[]; next_cursor?: string | null };

async function fetchPage(
  viewer: LogViewer,
  query: { tag?: ActivityTag; account_id?: string; cursor?: string },
): Promise<Page | undefined> {
  const params = { params: { query } };
  const result =
    viewer === "admin"
      ? await api.GET("/admin/activity", params)
      : viewer === "organizer"
        ? await api.GET("/organizer/activity", params)
        : await api.GET("/me/activity-log", params);
  return result.data;
}

const time = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

// ActivityLog lists the viewer's part of the activity log, newest first. New entries
// arrive through the shared live stream, which tells the list to reload; nothing polls.
export function ActivityLog({ viewer }: { viewer: LogViewer }) {
  const [tag, setTag] = useState<ActivityTag | undefined>();
  const [person, setPerson] = useState<{ id: string; name: string }>();
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [more, setMore] = useState(false);
  // Counts requests, so an answer that arrives after a newer request is dropped.
  const asked = useRef(0);

  const load = useCallback(() => {
    const n = ++asked.current;
    return fetchPage(viewer, { tag, account_id: person?.id }).then((page) => {
      if (n !== asked.current) return;
      if (!page) return setState("failed");
      setItems(page.items);
      setNext(page.next_cursor ?? null);
      setState("ready");
    });
  }, [viewer, tag, person]);

  useEffect(() => {
    const counter = asked;
    const reload = () => void load();
    reload();
    const stop = subscribeLive({ activity: reload, resync: reload });
    return () => {
      counter.current++; // drop answers still on the way
      stop();
    };
  }, [load]);

  async function loadMore() {
    if (!next) return;
    const n = asked.current;
    setMore(true);
    const page = await fetchPage(viewer, {
      tag,
      account_id: person?.id,
      cursor: next,
    });
    setMore(false);
    if (n !== asked.current) return; // the list was reloaded meanwhile
    if (!page) return setState("failed");
    setItems((prev) => [...prev, ...page.items]);
    setNext(page.next_cursor ?? null);
  }

  return (
    <section className="space-y-4" aria-label="Activity log">
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="Filter the activity log"
          className="attendee-filter-tabs activity-log-filters"
        >
          <button
            type="button"
            aria-pressed={!tag}
            onClick={() => setTag(undefined)}
          >
            All
          </button>
          {VIEWER_TAGS[viewer].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={tag === value}
              onClick={() => setTag(value)}
            >
              {TAG_LABELS[value]}
            </button>
          ))}
        </div>
        {person && (
          <Button variant="secondary" onClick={() => setPerson(undefined)}>
            {person.name} ✕
          </Button>
        )}
      </div>

      {state === "failed" && (
        <Alert>
          The activity log could not be loaded.{" "}
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        </Alert>
      )}
      {state === "ready" && items.length === 0 && (
        <EmptyState title="Nothing here yet">
          Activity from the last 90 days shows up here as it happens.
        </EmptyState>
      )}

      <ol className="activity-log">
        {items.map((entry) => {
          const Icon = ICONS[entry.tag];
          const { title, meta } = describe(entry);
          const by =
            viewer !== "attendee" && entry.actor_name && entry.actor_id
              ? { id: entry.actor_id, name: entry.actor_name }
              : undefined;
          return (
            <li key={entry.id} data-tag={entry.tag}>
              <Icon size={16} aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-medium">{title}</p>
                <p className="text-xs text-muted">
                  <time dateTime={entry.at}>
                    {time.format(new Date(entry.at))}
                  </time>
                  {by &&
                    (viewer === "admin" ? (
                      <>
                        {" · "}
                        <button
                          type="button"
                          className="underline"
                          onClick={() => setPerson(by)}
                        >
                          {by.name}
                        </button>
                      </>
                    ) : (
                      ` · ${by.name}`
                    ))}
                  {meta && ` · ${meta}`}
                  {entry.tag === "admin" &&
                    typeof entry.detail.account_id === "string" && (
                      <>
                        {" · "}
                        <Link
                          className="underline"
                          href={`/admin/users/${entry.detail.account_id}`}
                        >
                          View account
                        </Link>
                      </>
                    )}
                  {typeof entry.detail.report_id === "string" && (
                    <>
                      {" · "}
                      <Link
                        className="underline"
                        href={`/admin/reports/${entry.detail.report_id}`}
                      >
                        View report
                      </Link>
                    </>
                  )}
                  {viewer === "admin" &&
                    entry.tag === "admin" &&
                    entry.event_id && (
                      <>
                        {" · "}
                        <Link
                          className="underline"
                          href={`/admin/events/${entry.event_id}`}
                        >
                          View event
                        </Link>
                      </>
                    )}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {next && (
        <Button variant="secondary" loading={more} onClick={loadMore}>
          Show older
        </Button>
      )}
    </section>
  );
}
