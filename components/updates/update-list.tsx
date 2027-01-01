"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { Alert, Card, EmptyState } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import { subscribeLive } from "@/lib/live-events";

type Update = Schemas["PlatformUpdate"];

const posted = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

// Updates from Trybe, newest first. A new one appears as soon as its notification does.
export function UpdateList({
  updates,
  actions,
}: {
  updates: Update[] | undefined;
  actions?: (update: Update) => ReactNode;
}) {
  const router = useRouter();
  useEffect(
    () =>
      subscribeLive({
        message: (data) => {
          if (data.includes('"platform_update"')) router.refresh();
        },
        resync: () => router.refresh(),
      }),
    [router],
  );
  if (!updates)
    return <Alert>Updates couldn&apos;t be loaded. Try again shortly.</Alert>;
  if (updates.length === 0)
    return (
      <EmptyState title="No updates yet">
        News about Trybe, such as new features and planned maintenance, shows up
        here.
      </EmptyState>
    );
  return (
    <div className="space-y-4">
      {updates.map((update) => (
        <Card key={update.id} id={update.id} className="scroll-mt-6">
          <h2 className="text-base font-semibold break-words">
            {update.title}
          </h2>
          <p className="mt-1 text-xs text-muted">
            <time dateTime={update.created_at}>
              {posted.format(new Date(update.created_at))}
            </time>
          </p>
          <p className="mt-3 text-sm break-words whitespace-pre-line">
            {update.body}
          </p>
          {actions?.(update)}
        </Card>
      ))}
    </div>
  );
}
