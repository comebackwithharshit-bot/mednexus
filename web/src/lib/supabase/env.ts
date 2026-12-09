/**
 * MEDNEXUS Supabase Environment Configuration & Validation
 *
 * Strictly uses public URL + publishable key only; never reads or exposes
 * service-role credentials inside Next.js client/server persistence code.
 * Never logs or returns raw key values in diagnostics.
 */

export interface SupabaseEnvConfig {
  readonly url: string;
  readonly publishableKey: string;
  readonly appUrl: string;
}

export type SupabaseEnvValidationResult =
  | {
      readonly ok: true;
      readonly config: SupabaseEnvConfig;
    }
  | {
      readonly ok: false;
      readonly missing: readonly string[];
      readonly invalid: readonly string[];
      readonly message: string;
    };

export type EnvRecord = Readonly<Record<string, string | undefined>>;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function validateSupabaseEnv(
  source: EnvRecord = process.env
): SupabaseEnvValidationResult {
  const url = source.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const publishableKey =
    source.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  const rawAppUrl = source.NEXT_PUBLIC_APP_URL?.trim() ?? "";
  const appUrl = rawAppUrl || "http://localhost:3000";

  const missing: string[] = [];
  const invalid: string[] = [];

  if (!url) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  } else if (!isValidHttpUrl(url)) {
    invalid.push("NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!publishableKey) {
    missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  } else if (
    publishableKey.length < 16 ||
    publishableKey.includes("replace_with") ||
    publishableKey.includes("your_")
  ) {
    invalid.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }

  if (rawAppUrl && !isValidHttpUrl(rawAppUrl)) {
    invalid.push("NEXT_PUBLIC_APP_URL");
  }

  if (missing.length > 0 || invalid.length > 0) {
    const parts: string[] = [];
    if (missing.length > 0) {
      parts.push(`Missing environment variables: ${missing.join(", ")}`);
    }
    if (invalid.length > 0) {
      parts.push(`Invalid environment variables: ${invalid.join(", ")}`);
    }
    return {
      ok: false,
      missing,
      invalid,
      message: `${parts.join(". ")}. Persistence remains unavailable until configured.`,
    };
  }

  return {
    ok: true,
    config: {
      url: url.replace(/\/+$/, ""),
      publishableKey,
      appUrl: appUrl.replace(/\/+$/, ""),
    },
  };
}

export function readSupabaseEnv(source: EnvRecord = process.env): SupabaseEnvConfig {
  const result = validateSupabaseEnv(source);
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.config;
}
