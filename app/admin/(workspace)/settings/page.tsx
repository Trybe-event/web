import type { Metadata } from "next";

import { PlatformSettings } from "@/components/admin/platform-settings";
import { Alert } from "@/components/ui";
import { loadSettings } from "@/lib/admin";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const settings = await loadSettings();
  const now = new Date().getTime();
  return (
    <section
      className="max-w-2xl space-y-4 py-6"
      aria-labelledby="settings-heading"
    >
      <h1 id="settings-heading" className="font-display text-3xl font-bold">
        Settings
      </h1>
      {settings ? (
        <PlatformSettings settings={settings} now={now} />
      ) : (
        <Alert>The settings couldn&apos;t be loaded. Try again shortly.</Alert>
      )}
    </section>
  );
}
