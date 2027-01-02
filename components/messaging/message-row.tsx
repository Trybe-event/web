"use client";

import { Reply, SmilePlus } from "lucide-react";
import { useRef } from "react";

import { LinkCard, LinkLoading } from "@/components/messaging/link-card";
import { cn } from "@/components/ui";
import {
  isOwnMessage,
  messageTimeLabel,
  reactionSummary,
  swipeStep,
  withLinks,
  type Message,
} from "@/lib/messaging/thread";

const HOLD_MS = 450;

// One message. Sliding it right, with a finger or a mouse, answers it. Holding it on a
// touch screen opens its options; the button beside it does that for everyone else.
export function MessageRow({
  message,
  other,
  onReply,
  onOptions,
  onJump,
}: {
  message: Message;
  other: { attendee_id: string; full_name: string };
  // Missing once the chat has ended.
  onReply?: () => void;
  onOptions: (bubble: HTMLElement) => void;
  // Shows the quoted message; missing when it isn't loaded.
  onJump?: () => void;
}) {
  const mine = isOwnMessage(message, other.attendee_id);
  const bubble = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLSpanElement>(null);
  const touch = useRef<{
    x: number;
    y: number;
    at: number;
    swiping: boolean;
    reply: boolean;
  }>(undefined);

  // When a slide or a hold last ended: the click that follows it isn't a tap.
  const handled = useRef(-Infinity);

  // Moves the message with the finger, without rendering the chat for each step.
  function slide(offset: number, reply: boolean) {
    if (!bubble.current || !hint.current) return;
    bubble.current.style.transform = offset ? `translateX(${offset}px)` : "";
    bubble.current.style.transition = offset ? "none" : "";
    bubble.current.style.userSelect = offset ? "none" : "";
    hint.current.style.opacity = reply ? "1" : offset ? "0.4" : "0";
  }

  function release() {
    touch.current = undefined;
    slide(0, false);
  }

  const reactions = reactionSummary(message.reactions, other);
  const quote = message.reply_to;
  // The API refuses such an address; one broken card must never stop a chat from opening.
  const link =
    message.link && URL.canParse(message.link.url) ? message.link : undefined;
  const loading = !link && message.link_loading;
  const text = withLinks(message.body, link?.url);
  const quoteText = quote && (
    <>
      <span className="block text-xs font-semibold">
        {quote.sender_id === other.attendee_id ? other.full_name : "You"}
      </span>
      <span className="line-clamp-2 text-xs wrap-anywhere">{quote.body}</span>
    </>
  );
  const quoteStyle = cn(
    "mb-1.5 block w-full rounded-lg border-l-4 border-lime px-2.5 py-1.5 text-left",
    mine ? "bg-paper/15" : "bg-paper",
  );

  return (
    <li
      data-message={message.id}
      className={cn(
        "group relative flex touch-pan-y items-center rounded-xl",
        mine && "flex-row-reverse",
        reactions && "mb-3",
      )}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        touch.current = {
          x: event.clientX,
          y: event.clientY,
          at: event.timeStamp,
          swiping: false,
          reply: false,
        };
      }}
      onPointerMove={(event) => {
        const start = touch.current;
        if (!start) return;
        // A mouse button let go outside the message.
        if (event.buttons === 0) return release();
        const step = swipeStep(
          event.clientX - start.x,
          event.clientY - start.y,
          start.swiping,
        );
        if (step.cancelled) return release();
        if (step.swiping && !onReply) {
          start.swiping = true;
          return;
        }
        if (step.swiping && !start.swiping) {
          // Follow the pointer outside the message, and don't select its text on the way.
          event.currentTarget.setPointerCapture(event.pointerId);
          getSelection()?.removeAllRanges();
        }
        start.swiping = step.swiping;
        start.reply = step.reply;
        slide(step.offset, step.reply);
      }}
      onPointerUp={(event) => {
        const start = touch.current;
        if (!start) return;
        release();
        const held =
          event.pointerType !== "mouse" &&
          event.timeStamp - start.at >= HOLD_MS;
        if (start.swiping || held) handled.current = event.timeStamp;
        if (start.reply) onReply?.();
        else if (!start.swiping && held) {
          const target = bubble.current;
          // After this touch ends, or the browser counts it as a tap outside the menu.
          if (target) setTimeout(() => onOptions(target));
        }
      }}
      // The browser took the touch over to scroll.
      onPointerCancel={release}
      // Holding a link opens the message's options, not the browser's, and doesn't follow it.
      onContextMenu={(event) => {
        if (touch.current) event.preventDefault();
      }}
      // The browser would carry the link or the picture away instead.
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        if (event.timeStamp - handled.current < 400) event.preventDefault();
      }}
    >
      <span
        ref={hint}
        aria-hidden="true"
        className="absolute inset-y-0 left-2 flex items-center text-muted opacity-0"
      >
        <Reply size={18} />
      </span>
      <div
        ref={bubble}
        className={cn(
          "relative max-w-[80%] rounded-2xl px-3.5 py-2 transition-transform motion-reduce:transition-none pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]",
          (link || loading) && "w-80",
          mine
            ? "rounded-br-sm bg-ink text-paper"
            : "rounded-bl-sm border border-line bg-surface",
        )}
      >
        <span className="sr-only">{mine ? "You" : other.full_name}: </span>
        {quote &&
          (onJump ? (
            <button
              type="button"
              aria-label={`Show the quoted message: ${quote.body}`}
              className={quoteStyle}
              onClick={onJump}
            >
              {quoteText}
            </button>
          ) : (
            <div className={quoteStyle}>{quoteText}</div>
          ))}
        {loading && <LinkLoading mine={mine} />}
        {link && <LinkCard message={message} link={link} mine={mine} />}
        {text.length > 0 && (
          <p className="text-sm wrap-anywhere whitespace-pre-wrap">
            {text.map((part, index) =>
              part.href ? (
                <a
                  key={index}
                  href={part.href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  draggable={false}
                  className="underline underline-offset-2"
                >
                  {part.text}
                </a>
              ) : (
                part.text
              ),
            )}
          </p>
        )}
        <time
          dateTime={message.created_at}
          title={new Date(message.created_at).toLocaleString()}
          className={cn(
            "mt-0.5 block text-right text-[11px]",
            mine ? "text-paper/75" : "text-muted",
          )}
        >
          {messageTimeLabel(message.created_at)}
        </time>
        {reactions && (
          <span
            role="img"
            aria-label={reactions.label}
            className={cn(
              "absolute -bottom-3.5 rounded-full border border-line bg-surface px-1.5 text-sm leading-6 text-ink",
              mine ? "right-2" : "left-2",
            )}
          >
            {reactions.shown}
          </span>
        )}
      </div>
      <button
        type="button"
        aria-label={onReply ? "React, reply and more" : "Message options"}
        aria-haspopup="dialog"
        className="inline-flex size-11 shrink-0 items-center justify-center text-muted hover:text-ink focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
        onClick={() => bubble.current && onOptions(bubble.current)}
      >
        <SmilePlus size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
