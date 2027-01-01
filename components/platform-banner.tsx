"use client";

import { useEffect, useState } from "react";

import { api, type Schemas } from "@/lib/api/client";
import { listenLive } from "@/lib/live-events";
import { maintenanceState } from "@/lib/maintenance";
import { useNow } from "@/lib/use-now";

// What administrators tell everyone at the top of every page: their message, and the
// countdown to maintenance. Someone signed in sees a change the moment it is made, and
// only this part of the page reloads; a signed-out visitor sees it on the next page.
export function PlatformBanner({
  initial,
  now: serverNow,
}: {
  initial: Schemas["Platform"];
  now: number;
}) {
  const [platform, setPlatform] = useState(initial);
  useEffect(() => {
    const reload = () =>
      void api
        .GET("/platform")
        .then(({ data }) => data && setPlatform(data))
        .catch(() => undefined);
    return listenLive({ platform: reload, resync: reload });
  }, []);
  const { banner, maintenance } = platform;
  const now = useNow(serverNow, maintenance !== null);
  return (
    <>
      {maintenance && <MaintenanceNotice maintenance={maintenance} now={now} />}
      {banner && (
        <aside
          aria-label="Message from Trybe"
          className="bg-lime px-4 py-2 text-center text-sm font-semibold break-words text-lime-ink"
        >
          {banner}
        </aside>
      )}
    </>
  );
}

function MaintenanceNotice({
  maintenance,
  now,
}: {
  maintenance: Schemas["Maintenance"];
  now: number;
}) {
  const { started, startsIn, lasts, backIn } = maintenanceState(
    maintenance,
    now,
  );
  return (
    <aside
      aria-label="Maintenance"
      className="border-b border-line bg-ink px-4 py-2 text-center text-sm break-words text-paper"
    >
      <strong className="block">{maintenance.message}</strong>
      {started ? (
        <>
          Trybe is closed for maintenance. You can look around, but nothing you
          change will be saved.{" "}
          {backIn ? `We expect to reopen in ${backIn}.` : "We'll reopen soon."}
        </>
      ) : (
        <>
          Trybe closes for maintenance in{" "}
          <span role="timer" className="font-bold tabular-nums">
            {startsIn}
          </span>
          , for about {lasts}. Finish and save what you&apos;re doing.
        </>
      )}
    </aside>
  );
}
