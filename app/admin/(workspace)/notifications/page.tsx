import type { Metadata } from "next";

import { NotificationCenter } from "@/components/notifications/notification-center";
import { ToastProvider } from "@/components/ui";

export const metadata: Metadata = { title: "Notifications" };

// The administrator's notifications: new reports waiting for review. The layout
// confirms administrator access before this renders.
export default function AdministratorNotificationsPage() {
  return (
    <ToastProvider>
      <NotificationCenter workspace="admin" />
    </ToastProvider>
  );
}
