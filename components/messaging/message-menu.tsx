"use client";

import { Copy, Flag, Plus, Reply } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/components/ui";
import {
  MORE_EMOJIS,
  QUICK_EMOJIS,
  isOwnMessage,
  ownReaction,
  type Message,
  type ReactionEmoji,
} from "@/lib/messaging/thread";

const EDGE = 8;

// The options of one message: a row of emojis with more behind a plus, then reply, copy
// and report. A native popover beside the message: Escape and a tap outside close it.
export function MessageMenu({
  message,
  bubble,
  otherId,
  ended,
  onReact,
  onReply,
  onReport,
  onClose,
}: {
  message: Message;
  bubble: HTMLElement;
  otherId: string;
  // An ended chat leaves copy and report.
  ended: boolean;
  // Undefined takes the viewer's reaction away.
  onReact: (emoji: ReactionEmoji | undefined) => void;
  onReply: () => void;
  onReport: () => void;
  onClose: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const [all, setAll] = useState(false);
  const mine = ownReaction(message, otherId);

  // Opens above the message when there is room, otherwise below, always on screen.
  useEffect(() => {
    const panel = menu.current;
    if (!panel) return;
    if (!panel.matches(":popover-open")) {
      panel.showPopover();
      // Closing gives the focus back to where it was.
      panel.querySelector("button")?.focus();
    }
    const at = bubble.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = panel;
    const above = at.top - height - EDGE;
    const keep = (value: number, max: number) =>
      `${Math.round(Math.max(EDGE, Math.min(value, max - EDGE)))}px`;
    panel.style.top = keep(
      above >= EDGE ? above : at.bottom + EDGE,
      window.innerHeight - height,
    );
    panel.style.left = keep(at.left, window.innerWidth - width);
  }, [bubble, all]);

  const close = () => menu.current?.hidePopover();
  const emojis = all ? [...QUICK_EMOJIS, ...MORE_EMOJIS] : QUICK_EMOJIS;
  const item =
    "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold hover:bg-paper";

  return (
    <div
      ref={menu}
      popover="auto"
      role="dialog"
      aria-label="Message options"
      className="fixed inset-auto m-0 w-[296px] rounded-2xl border border-line bg-surface p-2 text-ink shadow-lg"
      onToggle={(event) => {
        if (event.newState === "closed") onClose();
      }}
    >
      {!ended && (
        <div
          role="group"
          aria-label="React"
          className="grid max-h-56 grid-cols-7 overflow-y-auto"
        >
          {emojis.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`React with ${emoji}`}
              aria-pressed={emoji === mine}
              className={cn(
                "inline-flex h-11 items-center justify-center rounded-xl text-xl hover:bg-paper",
                emoji === mine && "bg-lime hover:bg-lime",
              )}
              onClick={() => {
                onReact(emoji === mine ? undefined : emoji);
                close();
              }}
            >
              {emoji}
            </button>
          ))}
          {!all && (
            <button
              type="button"
              aria-label="More emojis"
              className="inline-flex h-11 items-center justify-center rounded-xl text-muted hover:bg-paper hover:text-ink"
              onClick={() => setAll(true)}
            >
              <Plus size={20} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      <div className={ended ? undefined : "mt-1 border-t border-line pt-1"}>
        {!ended && (
          <button
            type="button"
            className={item}
            onClick={() => {
              close();
              onReply();
            }}
          >
            <Reply size={16} aria-hidden="true" /> Reply
          </button>
        )}
        <button
          type="button"
          className={item}
          onClick={() => {
            void navigator.clipboard?.writeText(message.body).catch(() => {});
            close();
          }}
        >
          <Copy size={16} aria-hidden="true" /> Copy
        </button>
        {!isOwnMessage(message, otherId) && (
          <button
            type="button"
            className={item}
            onClick={() => {
              close();
              onReport();
            }}
          >
            <Flag size={16} aria-hidden="true" /> Report
          </button>
        )}
      </div>
    </div>
  );
}
