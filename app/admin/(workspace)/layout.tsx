import Link from "next/link";
import type { ReactNode } from "react";
import { SignOut } from "@/components/auth/sign-out";
import { ThemeToggle } from "@/components/auth/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Alert, ButtonLink, Logo } from "@/components/ui";
import { requireAdministrator } from "@/lib/admin";

export default async function AdministratorLayout({
  children,
}: {
  children: ReactNode;
}) {
  const allowed = await requireAdministrator();
  return (
    <main className="workspace">
      <header className="workspace-header">
        <Link href="/admin" aria-label="Trybe admin home">
          <Logo />
        </Link>
        <div>
          <span className="workspace-badge">Moderation workspace</span>
          {allowed && (
            <NotificationBell workspace="admin" className="theme-button" />
          )}
          <ThemeToggle />
          <SignOut />
        </div>
      </header>
      {allowed && (
        <nav
          aria-label="Admin"
          className="mb-4 flex gap-4 text-sm font-semibold"
        >
          <Link href="/admin">Overview</Link>
          <Link href="/admin/reports">Reports</Link>
        </nav>
      )}
      {allowed ? (
        children
      ) : (
        <Alert>
          Moderation access could not be confirmed.{" "}
          <ButtonLink href="/admin">Try again</ButtonLink>
        </Alert>
      )}
    </main>
  );
}
