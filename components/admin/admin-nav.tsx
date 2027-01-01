"use client";

import {
  Activity,
  CalendarDays,
  Flag,
  LayoutDashboard,
  Megaphone,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// The admin portal's sections: a sidebar on wide screens and a segmented control on
// phones (CSS in .admin-nav).
const SECTIONS = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Users", href: "/admin/users", icon: Users },
  { label: "Events", href: "/admin/events", icon: CalendarDays },
  { label: "Reports", href: "/admin/reports", icon: Flag },
  { label: "Updates", href: "/admin/updates", icon: Megaphone },
  { label: "Activity", href: "/admin/activity", icon: Activity },
  { label: "Settings", href: "/admin/settings", icon: Settings },
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="admin-nav">
      {SECTIONS.map(({ label, href, icon: Icon }) => {
        const current =
          href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className="organizer-nav-item"
            aria-current={current ? "page" : undefined}
          >
            <Icon size={17} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
