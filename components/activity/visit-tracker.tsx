"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { api } from "@/lib/api/client";

const SITE_PATH = /^\/[A-Za-z0-9/_.-]{0,200}$/;

// VisitTracker records each page a signed-in person opens in their activity log: the
// path only, never the query. It renders nothing.
export function VisitTracker() {
  const path = usePathname();
  useEffect(() => {
    if (SITE_PATH.test(path))
      void api.POST("/me/visits", { body: { path } }).catch(() => undefined);
  }, [path]);
  return null;
}
