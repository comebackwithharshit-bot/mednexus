"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { validateSupabaseEnv } from "./env";

let cachedBrowserClient: SupabaseClient | null = null;

/**
 * Creates (or reuses in browser) the RLS-enforced Supabase SSR browser client.
 * Returns null if public Supabase environment variables are not configured.
 */
export function createBrowserSupabaseClient(): SupabaseClient | null {
  if (typeof window !== "undefined" && cachedBrowserClient) {
    return cachedBrowserClient;
  }

  const env = validateSupabaseEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });

  if (!env.ok) {
    return null;
  }

  const client = createBrowserClient(env.config.url, env.config.publishableKey);

  if (typeof window !== "undefined") {
    cachedBrowserClient = client;
  }

  return client;
}
