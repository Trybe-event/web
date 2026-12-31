import type { Metadata } from "next";

import { AuthPage } from "@/components/auth/auth-page";
import { parseTeamParam, TEAM_PARAM } from "@/lib/routes";

export const metadata: Metadata = { title: "Organizer sign up" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <AuthPage
      type="organizer"
      mode="sign-up"
      inviteId={parseTeamParam((await searchParams)[TEAM_PARAM])}
    />
  );
}
