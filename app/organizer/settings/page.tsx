import type { Metadata } from "next";
import {
  WorkspaceShell,
  WorkspaceUnavailable,
} from "@/components/auth/workspace";
import { OrganizerSettings } from "@/components/organizer/workspace-sections";
import { serverApi } from "@/lib/api/server";
import { requireAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Workspace settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const access = await requireAccount("organizer");
  if ("unavailable" in access) return <WorkspaceUnavailable type="organizer" />;
  const result = await (
    await serverApi()
  )
    .GET("/organizer/verification", { signal: AbortSignal.timeout(8000) })
    .catch(() => undefined);
  const { section } = await searchParams;
  return (
    <WorkspaceShell type="organizer" organizerAccount={access.account}>
      <section className="organizer-section-heading">
        <h1>Settings</h1>
        <p>
          Manage your business, team, communications, account access and
          payouts.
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
