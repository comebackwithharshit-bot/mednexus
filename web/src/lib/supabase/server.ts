import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { readSupabaseEnv, validateSupabaseEnv } from "./env";

/**
 * Creates a request-scoped Supabase Server Client bound to Next.js App Router
 * async cookies() with RLS enforced via the authenticated user's JWT.
 */
export async function createServerSupabaseClient(): Promise<SupabaseClient> {
  const config = readSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called inside a Server Component where mutating response cookies is ignored;
          // request middleware refreshes expired sessions on the NextResponse object.
        }
      },
    },
  });
}

/**
 * Helper for Next.js middleware / proxy session refresh without exposing service keys.
 * Ready for Phase 2 authentication gating; currently non-blocking when unconfigured.
 */
export async function updateSupabaseSession(
  request: NextRequest
): Promise<{ response: NextResponse; userId: string | null }> {
  let response = NextResponse.next({ request });
  const env = validateSupabaseEnv();

  if (!env.ok) {
    return { response, userId: null };
  }

  const supabase = createServerClient(
    env.config.url,
    env.config.publishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, userId: user?.id ?? null };
}
