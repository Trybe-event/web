import Link from "next/link";
import type { ReactNode } from "react";
import { VisitTracker } from "@/components/activity/visit-tracker";
import { AdminNav } from "@/components/admin/admin-nav";
import { SignOut } from "@/components/auth/sign-out";
import { ThemeToggle } from "@/components/auth/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Alert, ButtonLink, Logo } from "@/components/ui";
import { TwoStepCheck } from "@/components/admin/two-step-check";
import { administratorState } from "@/lib/admin";

export default async function AdministratorLayout({
  children,
}: {
  children: ReactNode;
}) {
  const state = await administratorState();
  const allowed = state === "allowed";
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
      {allowed ? (
        <div className="admin-body">
          <VisitTracker />
          <AdminNav />
          <div className="min-w-0">{children}</div>
        </div>
      ) : state === "challenge" || state === "setup" ? (
        <div className="mt-6">
          <TwoStepCheck mode={state} />
        </div>
      ) : (
        <Alert>
          Moderation access could not be confirmed.{" "}
          <ButtonLink href="/admin">Try again</ButtonLink>
        </Alert>
      )}
    </main>
  );
}
