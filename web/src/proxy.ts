import type { NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/server";

/**
 * Next.js 16 proxy hook keeping Supabase SSR auth cookies refreshed
 * across page reloads without blocking public Guest Demo exploration.
 */
export async function proxy(request: NextRequest) {
  const { response } = await updateSupabaseSession(request);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
