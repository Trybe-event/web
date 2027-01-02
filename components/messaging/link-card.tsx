import { Link2 } from "lucide-react";

import { cn } from "@/components/ui";
import type { Message } from "@/lib/messaging/thread";

const frame = (mine: boolean) =>
  cn(
    "-mx-2.5 -mt-1 mb-2 overflow-hidden rounded-xl",
    mine ? "bg-paper/15" : "bg-paper",
  );

// Holds the card's place while the page is read. The link below it already works.
export function LinkLoading({ mine }: { mine: boolean }) {
  return (
    <div
      role="img"
      aria-label="Loading the preview"
      className={cn("link-loading", frame(mine))}
    >
      <i />
      <i />
      <i />
    </div>
  );
}

// The page behind a message's link. The address shown is the link's own, never what the page
// calls itself, so a card can't pose as another site.
export function LinkCard({
  message,
  link,
  mine,
}: {
  message: Message;
  link: NonNullable<Message["link"]>;
  mine: boolean;
}) {
  const { image } = link;
  // WhatsApp's published rule for a large picture. Anything else sits beside the text.
  const large = image && image.width >= 300 && image.width <= image.height * 4;
  const picture = image && (
    // Our own copy, behind the chat's permission check.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/conversations/${message.conversation_id}/messages/${message.id}/link-image`}
      width={image.width}
      height={image.height}
      alt=""
      loading="lazy"
      draggable={false}
      className={
        large
          ? "h-auto max-h-80 w-full object-cover"
          : "m-2 mr-0 size-16 shrink-0 rounded-lg object-cover"
      }
    />
  );
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      draggable={false}
      className={cn(
        "link-card",
        frame(mine),
        large ? "block" : "flex items-center",
      )}
    >
      {picture}
      <span className="block min-w-0 flex-1 px-3 py-2.5">
        <span className="line-clamp-2 text-sm leading-snug font-semibold wrap-anywhere">
          {link.title}
        </span>
        {link.description && (
          <span
            className={cn(
              "mt-0.5 text-xs leading-snug wrap-anywhere opacity-80",
              large ? "line-clamp-2" : "line-clamp-1",
            )}
          >
            {link.description}
          </span>
        )}
        <span className="mt-1 flex items-center gap-1 text-xs opacity-80">
          <Link2 size={12} aria-hidden="true" className="shrink-0" />
          <span className="truncate">
            {new URL(link.url).hostname.replace(/^www\./, "")}
          </span>
        </span>
      </span>
    </a>
  );
}
