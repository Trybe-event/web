import type { Metadata } from "next";
import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import { OrganizerSettings } from "@/components/organizer/workspace-sections";
import { serverApi } from "@/lib/api/server";
import { requireAccount } from "@/lib/session";
import { hasRole } from "@/lib/team";

export const metadata: Metadata = { title: "Workspace settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const access = await requireAccount("organizer");
  if ("unavailable" in access) return <WorkspaceUnavailable type="organizer" />;
  const isOwner = hasRole(access.account, "owner");
  const result = isOwner
    ? await (
        await serverApi()
      )
        .GET("/organizer/verification", { signal: AbortSignal.timeout(8000) })
        .catch(() => undefined)
    : undefined;
  const { section } = await searchParams;
  return (
    <WorkspaceShell type="organizer" organizerAccount={access.account}>
      <section className="organizer-section-heading">
        <h1>Settings</h1>
        <p>
          {isOwner
            ? "Manage your business, team, communications, account access and payouts."
            : "See your role and manage your own sign-in."}
        </p>
      </section>
      <OrganizerSettings
        // A notification opened from Settings itself has to switch the section.
        key={section === "verification" ? "verification" : "settings"}
        account={access.account}
        verification={result?.data?.verification}
        section={section === "verification" ? "Verification" : "Business"}
      />
    </WorkspaceShell>
  );
}
