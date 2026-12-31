import { loadPlatform } from "@/lib/platform";

// The message an administrator put at the top of every page.
export async function PlatformBanner() {
  const { banner } = await loadPlatform();
  return banner ? (
    <aside
      aria-label="Message from Trybe"
      className="bg-lime px-4 py-2 text-center text-sm font-semibold break-words text-lime-ink"
    >
      {banner}
    </aside>
  ) : null;
}
