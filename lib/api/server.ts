// Server-side API client for server components and route handlers. It calls the Go API
// directly with the caller's Clerk session and the proxy secret. Never import it from
// client components: `server-only` makes that a build error.
import "server-only";

import { auth } from "@clerk/nextjs/server";
import createClient from "openapi-fetch";

import type { paths } from "./schema";
import { authConfigured } from "../auth-config";

export const PROXY_SECRET_HEADER = "X-Trybe-Proxy-Secret";

export function apiBaseUrl(): string {
  const url = process.env.API_INTERNAL_URL;
  if (!url) throw new Error("API_INTERNAL_URL is not set");
  return url.replace(/\/$/, "");
}

export function proxyHeaders(): Record<string, string> {
  const secret = process.env.PROXY_SHARED_SECRET;
  return secret ? { [PROXY_SECRET_HEADER]: secret } : {};
}

export async function serverApi() {
  const token = authConfigured() ? await (await auth()).getToken() : null;
  const headers = proxyHeaders();
  if (token) headers.Authorization = `Bearer ${token}`;
  return createClient<paths>({
    baseUrl: apiBaseUrl(),
    headers,
    cache: "no-store",
  });
}
