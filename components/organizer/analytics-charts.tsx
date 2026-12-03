import {
  CircleHelp,
  Minus,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui";
import type { Change } from "@/lib/event-analytics";

// Charts for the analytics page. Each answers one question, every number is written
// next to its mark in text colours, and marks carry hover titles, so nothing depends
// on seeing the colour. Colours come from validated tokens (--chart-bar, --status-*).

export function Section({
  title,
  question,
  className = "",
  children,
}: {
  title: string;
  question: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={`min-w-0 space-y-4 p-4 sm:p-5 ${className}`}>
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted">{question}</p>
      </div>
      {children}
    </Card>
  );
}

const CHANGE_STYLE = {
  up: {
    icon: TrendingUp,
    color: "var(--success)",
    background: "var(--success-surface)",
  },
  down: {
    icon: TrendingDown,
    color: "var(--danger)",
    background: "var(--danger-surface)",
  },
  flat: {
    icon: Minus,
    color: "var(--muted)",
    background: "var(--chart-track)",
  },
} as const;

// Info shows a figure's definition while its label line is hovered, or on focus for
// keyboard and touch. The tip is placed against the tile (its nearest positioned
// parent), not the icon, so it spans the tile's width and never runs off a phone.
function Info({ label, text }: { label: string; text: string }) {
  return (
    <span className="inline-flex">
      <span
        tabIndex={0}
        role="img"
        aria-label={`${label}: ${text}`}
        className="inline-flex rounded-full text-muted outline-none focus-visible:ring-2"
      >
        <CircleHelp size={14} aria-hidden="true" />
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute inset-x-2 top-9 z-10 hidden rounded-md border border-line bg-surface p-2 text-xs text-ink shadow-sm group-hover:block group-focus-within:block"
      >
        {text}
      </span>
    </span>
  );
}

// Stat is one headline figure: its label and definition, the value, a change note
// below and, for shares such as "checked in of admitted", a progress bar.
export function Stat({
  label,
  info,
  value,
  of,
  change,
  meter,
}: {
  label: string;
  info: string;
  value: string;
  // The whole the value is part of, shown small after it: "1 / 2".
  of?: string;
  change: Change;
  // A share from 0 to 1 drawn as a bar under the note.
  meter?: number;
}) {
  const style = CHANGE_STYLE[change.direction];
  const Icon = style.icon;
  return (
    <Card className="relative flex min-w-0 flex-col gap-1.5 p-4">
      {/* The whole label line is the hover target, so a mouse need not land on the
          small icon; touch and keyboard open the tip by focusing the icon. */}
      <p className="group flex cursor-default items-center justify-between gap-2 text-sm text-muted">
        <span className="truncate">{label}</span>
        <Info label={label} text={info} />
      </p>
      <p className="text-2xl font-bold tabular-nums tracking-tight sm:text-3xl">
        {value}
        {of && (
          <span className="text-base font-medium text-muted"> / {of}</span>
        )}
      </p>
      <span
        className="inline-flex max-w-full items-start gap-1 self-start rounded-md px-1.5 py-0.5 text-xs leading-snug font-medium"
        style={{ color: style.color, background: style.background }}
      >
        <Icon size={13} aria-hidden="true" className="shrink-0" />
        <span>{change.text}</span>
      </span>
      {meter != null && (
        <div
          aria-hidden="true"
          className="mt-1 h-1.5 rounded"
          style={{ background: "var(--chart-track)" }}
        >
          <div
            className="h-1.5 rounded"
            style={{
              width: `${Math.min(100, Math.max(meter > 0 ? 2 : 0, meter * 100))}%`,
              background: "var(--chart-bar)",
            }}
          />
        </div>
      )}
    </Card>
  );
}

// Bars is a ranked list: a label, its figure in words, and a bar for the share.
export function Bars({
  rows,
}: {
  rows: { label: string; figure: string; share: number; hint?: string }[];
}) {
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.label} title={`${row.label}: ${row.figure}`}>
          <p className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words">
              {row.label}
              {row.hint && <span className="text-muted"> · {row.hint}</span>}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {row.figure}
            </span>
          </p>
          <div
            aria-hidden="true"
            className="mt-1 h-2.5 rounded"
            style={{ background: "var(--chart-track)" }}
          >
            {row.share > 0 && (
              <div
                className="h-2.5 rounded"
                style={{
                  width: `${Math.max(1.5, Math.min(100, row.share))}%`,
                  background: "var(--chart-bar)",
                }}
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 border-t border-line pt-3 text-sm">
      <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

// StatusSplit is one bar split by status, with a 2px gap between parts and a legend
// that gives every count.
export function StatusSplit({
  parts,
}: {
  parts: { label: string; value: number; color: string }[];
}) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div className="space-y-3">
      <div
        aria-hidden="true"
        className="flex h-6 gap-[2px] overflow-hidden rounded"
        style={{ background: total ? undefined : "var(--chart-track)" }}
      >
        {shown.map((p) => (
          <div
            key={p.label}
            title={`${p.label}: ${p.value}`}
            style={{ flexGrow: p.value, background: p.color }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {parts.map((p) => (
          <li key={p.label} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-2.5 rounded-sm"
              style={{ background: p.color }}
            />
            {p.label}{" "}
            <span className="font-semibold tabular-nums">
              {p.value.toLocaleString("en")}
            </span>
            {total > 0 && (
              <span className="text-muted">
                ({Math.round((p.value / total) * 100)}%)
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Line draws a single series over time as a line with a light fill, an optional
// dashed reference (such as capacity) and a highlighted point (the latest total, or
// the busiest hour) labelled in words. Labels are HTML, so they stay readable on
// phones; the line itself scales to the width.
export function Line({
  points,
  unit,
  reference,
  highlight,
  height = 200,
}: {
  points: { label: string; value: number }[];
  unit: string;
  reference?: { value: number; label: string };
  highlight?: { index: number; text: string };
  height?: number;
}) {
  const top =
    Math.max(1, reference?.value ?? 0, ...points.map((p) => p.value)) * 1.12;
  const n = points.length;
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - (v / top) * 100;
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  const h = highlight ? points[highlight.index] : undefined;
  return (
    <figure className="space-y-2">
      {/* overflow-x-clip: each point's hover area is centred on it, so the last one
          would otherwise stick out and widen the page. */}
      <div className="relative overflow-x-clip" style={{ height }}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          {[0.25, 0.5, 0.75].map((g) => (
            <line
              key={g}
              x1="0"
              x2="100"
              y1={100 - g * 100}
              y2={100 - g * 100}
              stroke="var(--line)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polygon
            points={`0,100 ${line} 100,100`}
            fill="var(--chart-bar)"
            fillOpacity="0.12"
          />
          <polyline
            points={line}
            fill="none"
            stroke="var(--chart-bar)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          {reference && (
            <line
              x1="0"
              x2="100"
              y1={y(reference.value)}
              y2={y(reference.value)}
              stroke="var(--muted)"
              strokeWidth="1.5"
              strokeDasharray="5 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {reference && (
          <span
            className="absolute right-0 -translate-y-full pb-0.5 text-xs text-muted"
            style={{ top: `${y(reference.value)}%` }}
          >
            {reference.label}
          </span>
        )}
        {points.map((p, i) => (
          <span
            key={`${p.label}-${i}`}
            title={`${p.label}: ${p.value} ${unit}`}
            className="absolute top-0 h-full -translate-x-1/2"
            style={{ left: `${x(i)}%`, width: `${100 / Math.max(n, 1)}%` }}
          />
        ))}
        {h && highlight && (
          <>
            <span
              aria-hidden="true"
              className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
              style={{
                left: `${x(highlight.index)}%`,
                top: `${y(h.value)}%`,
                background: "var(--chart-bar)",
                borderColor: "var(--surface)",
              }}
            />
            <span
              className="absolute whitespace-nowrap text-xs font-semibold"
              style={{
                top: `${y(h.value)}%`,
                ...(x(highlight.index) > 60
                  ? {
                      right: `${100 - x(highlight.index)}%`,
                      transform: "translate(-10px, -130%)",
                    }
                  : {
                      left: `${x(highlight.index)}%`,
                      transform: "translate(10px, -130%)",
                    }),
              }}
            >
              {highlight.text}
            </span>
          </>
        )}
      </div>
      {/* Phones get at most 4 axis labels, wider screens up to 7. */}
      <Axis
        labels={points.map((p) => p.label)}
        most={4}
        className="sm:hidden"
      />
      <Axis
        labels={points.map((p) => p.label)}
        most={7}
        className="hidden sm:block"
      />
      <figcaption className="sr-only">
        {points.map((p) => `${p.label}: ${p.value} ${unit}`).join(". ")}
      </figcaption>
    </figure>
  );
}

// Axis writes at most `most` labels under a Line, evenly spaced, always keeping the
// first and the last and dropping one that would crowd the last.
function Axis({
  labels,
  most,
  className,
}: {
  labels: string[];
  most: number;
  className: string;
}) {
  const n = labels.length;
  const every = Math.max(1, Math.ceil((n - 1) / (most - 1)));
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  return (
    <div
      aria-hidden="true"
      className={`relative h-4 border-t border-line text-[11px] text-muted ${className}`}
    >
      {labels.map((label, i) => {
        const last = i === n - 1;
        if (!last && (i % every !== 0 || n - 1 - i < every)) return null;
        return (
          <span
            key={`${label}-${i}`}
            className="absolute top-1 whitespace-nowrap"
            style={{
              left: `${x(i)}%`,
              transform:
                n === 1
                  ? "translateX(-50%)"
                  : i === 0
                    ? "none"
                    : last
                      ? "translateX(-100%)"
                      : "translateX(-50%)",
            }}
          >
            {label}
          </span>
        );
      })}
    </div>
  );
}
