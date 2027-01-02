"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Card, Input, Select } from "@/components/ui";
import { api, errorMessage, type Schemas } from "@/lib/api/client";
import {
  checkedInOn,
  checkInDays,
  checkInsCsv,
  eventToday,
  searchByName,
  type CheckInRow,
} from "@/lib/check-in";
import {
  checkInOutcome,
  PassScanner,
  type Outcome,
} from "@/components/check-in/pass-scanner";

type Registration = Schemas["OrganizerRegistration"];

export function CheckInDesk({
  eventId,
  timezone,
  registrations,
}: {
  eventId: string;
  timezone: string;
  registrations: Registration[];
}) {
  const [rows, setRows] = useState<CheckInRow[]>([]);
  // Today comes from the server (the event's time zone, the day check-ins are recorded
  // against); the device clock is only a fallback until the first answer arrives.
  const [serverToday, setServerToday] = useState<string | null>(null);
  const [mode, setMode] = useState<"daily" | "once">("daily");
  const [viewDay, setViewDay] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const today = serverToday ?? eventToday(timezone);
  const shownDay = viewDay ?? today;

  const reload = useCallback(async () => {
    const { data } = await api.GET("/organizer/events/{eventId}/check-ins", {
      params: { path: { eventId } },
    });
    if (data) {
      setRows(data.items as CheckInRow[]);
      if (data.today) setServerToday(data.today);
      if (data.mode) setMode(data.mode);
    }
  }, [eventId]);

  useEffect(() => {
    api
      .GET("/organizer/events/{eventId}/check-ins", {
        params: { path: { eventId } },
      })
      .then(({ data }) => {
        if (!data) return;
        setRows(data.items as CheckInRow[]);
        if (data.today) setServerToday(data.today);
        if (data.mode) setMode(data.mode);
      })
      .catch(() => {});
  }, [eventId]);

  const checkIn = useCallback(
    // Resolves true once Trybe answered (checked in, already in, or refused), false
    // when it could not be reached, so the camera knows whether to try again.
    async (
      body: { code: string } | { registration_id: string },
    ): Promise<boolean> => {
      if (sending.current) return false;
      sending.current = true;
      setBusy(true);
      try {
        const { data, error } = await api.POST(
          "/organizer/events/{eventId}/check-ins",
          {
            params: { path: { eventId } },
            body,
            signal: AbortSignal.timeout(15000),
          },
        );
        if (!data) {
          setOutcome({ tone: "danger", text: errorMessage(error) });
          return true;
        }
        setOutcome(checkInOutcome(data));
        await reload();
        return true;
      } catch {
        setOutcome({
          tone: "danger",
          text: "Could not reach Trybe. Try again.",
        });
        return false;
      } finally {
        sending.current = false;
        setBusy(false);
      }
    },
    [eventId, reload],
  );

  const checkInCode = useCallback(
    (code: string) => checkIn({ code }),
    [checkIn],
  );

  // Daily: who is in today. Once: anyone checked in on any day counts.
  const inToday =
    mode === "once"
      ? new Set(rows.map((row) => row.registration_id))
      : checkedInOn(rows, today);
  const days = checkInDays(rows, today);
  const shown =
    mode === "once" ? rows : rows.filter((row) => row.event_day === shownDay);
  const admitted = registrations.filter((r) => r.status === "active");
  const query = search.trim();
  const { items: matches, total: matchCount } = searchByName(admitted, query);

  function download() {
    const blob = new Blob([checkInsCsv(rows)], {
      type: "text/csv;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `check-ins-${eventId}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <div className="space-y-6">
      <PassScanner
        heading={
          <>
            <h2 className="text-lg font-bold">Check people in</h2>
            <p className="text-sm text-muted">
              {mode === "once"
                ? `${inToday.size} of ${admitted.length} admitted checked in (once for the whole event).`
                : `${inToday.size} of ${admitted.length} admitted checked in today (${today}).`}
            </p>
          </>
        }
        checkIn={checkInCode}
        busy={busy}
        outcome={outcome}
      />

      <Card className="space-y-3 p-5">
        <h2 className="text-lg font-bold">Find by name</h2>
        <p className="text-sm text-muted">
          For people without their phone or pass.
        </p>
        <Input
          aria-label="Search admitted attendees"
          placeholder="First name or surname"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <ul className="divide-y divide-line">
          {matches.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span>{r.attendee_name}</span>
              {inToday.has(r.id) ? (
                <span className="text-sm text-muted">Checked in</span>
              ) : (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void checkIn({ registration_id: r.id })}
                >
                  Check in
                </Button>
              )}
            </li>
          ))}
          {query && !matches.length && (
            <li className="py-2 text-sm text-muted">
              No admitted attendee matches.
            </li>
          )}
        </ul>
        {matchCount > matches.length && (
          <p className="text-sm text-muted">
            Showing {matches.length} of {matchCount}. Type more of the name to
            narrow it down.
          </p>
        )}
      </Card>

      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">
            {mode === "once"
              ? `Checked in (${shown.length})`
              : shownDay === today
                ? `Checked in today (${shown.length})`
                : `Checked in on ${shownDay} (${shown.length})`}
          </h2>
          <Button
            variant="secondary"
            size="sm"
            disabled={!rows.length}
            onClick={download}
          >
            Download CSV
          </Button>
        </div>
        {mode === "daily" && days.length > 1 && (
          <label className="flex items-center gap-2 text-sm">
            Day
            <Select
              value={shownDay}
              onChange={(event) =>
                setViewDay(
                  event.target.value === today ? null : event.target.value,
                )
              }
            >
              {days.map((d) => (
                <option key={d} value={d}>
                  {d === today ? `Today (${d})` : d}
                </option>
              ))}
            </Select>
          </label>
        )}
        <ul className="divide-y divide-line text-sm">
          {shown.slice(0, 50).map((row) => (
            <li
              key={`${row.registration_id}-${row.event_day}`}
              className="flex justify-between gap-3 py-2"
            >
              <span>{row.attendee_name}</span>
              <span className="text-muted">
                {row.event_day},{" "}
                {new Date(row.checked_in_at).toLocaleTimeString()} ({row.method}
                )
              </span>
            </li>
          ))}
          {!shown.length && (
            <li className="py-2 text-muted">
              {mode === "daily" && shownDay === today
                ? "No one has checked in yet today. Scan a pass or find someone by name to start."
                : "No check-ins yet. Scan a pass or find someone by name to start."}
            </li>
          )}
        </ul>
        {shown.length > 50 && (
          <p className="text-xs text-muted">
            Showing the latest 50. The CSV has every day and everyone.
          </p>
        )}
      </Card>
    </div>
  );
}
