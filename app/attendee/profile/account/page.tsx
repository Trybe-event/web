import type { Metadata } from "next";

import { AccountActions } from "@/components/attendee/account-actions";
import { UnavailableNotice } from "@/components/auth/workspace";
import { requireAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const g = await requireAccount("attendee");
  if ("unavailable" in g) return <UnavailableNotice href="/attendee/profile" />;
  return <AccountActions />;
}
