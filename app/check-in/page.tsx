import type { Metadata } from "next";
import Link from "next/link";

import { HelperCheckIn } from "@/components/check-in/helper-check-in";
import { Logo } from "@/components/ui";

export const metadata: Metadata = {
  title: "Check people in",
  robots: { index: false, follow: false },
};

// The page a door helper opens from their link. It needs no account.
export default function HelperCheckInPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-6 px-4 py-10">
      <Link href="/" aria-label="Trybe home">
        <Logo />
      </Link>
      <HelperCheckIn />
    </main>
  );
}
