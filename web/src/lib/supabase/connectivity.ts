/**
 * MEDNEXUS Non-Mutating Supabase Connectivity Verification
 *
 * Performs strictly read-only GET probes using public URL + publishable key only.
 * Never logs or returns key values, and never creates/alters remote state.
 */

import { validateSupabaseEnv, type EnvRecord } from "./env";

export type ConnectivityClassification =
  | "ENV_NOT_CONFIGURED"
  | "NETWORK_UNREACHABLE"
  | "INVALID_CREDENTIALS"
  | "SCHEMA_MISSING"
  | "AUTH_REQUIRED_RLS_ACTIVE"
  | "REACHABLE_SCHEMA_READY";

export interface SupabaseConnectivityReport {
  readonly classification: ConnectivityClassification;
  readonly projectReachable: boolean;
  readonly authEndpointStatus: number | null;
  readonly restFacilitiesStatus: number | null;
  readonly detail: string;
}

export async function checkSupabaseConnectivity(
  envSource: EnvRecord = process.env,
  fetchFn: typeof fetch = fetch
): Promise<SupabaseConnectivityReport> {
  const envResult = validateSupabaseEnv(envSource);
  if (!envResult.ok) {
    return {
      classification: "ENV_NOT_CONFIGURED",
      projectReachable: false,
      authEndpointStatus: null,
      restFacilitiesStatus: null,
      detail: envResult.message,
    };
  }

  const { url, publishableKey } = envResult.config;

  let authStatus: number | null = null;
  try {
    const authRes = await fetchFn(`${url}/auth/v1/settings`, {
      method: "GET",
      headers: {
        apikey: publishableKey,
        Accept: "application/json",
      },
    });
    authStatus = authRes.status;

    if (authStatus === 401 || authStatus === 403) {
      return {
        classification: "INVALID_CREDENTIALS",
        projectReachable: true,
        authEndpointStatus: authStatus,
        restFacilitiesStatus: null,
        detail: `Supabase auth endpoint reached (HTTP ${authStatus}), publishable credential was rejected.`,
      };
    }
  } catch (error) {
    return {
      classification: "NETWORK_UNREACHABLE",
      projectReachable: false,
      authEndpointStatus: null,
      restFacilitiesStatus: null,
      detail:
        error instanceof Error
          ? `Unable to reach Supabase host: ${error.message}`
          : "Unable to reach Supabase host.",
    };
  }

  try {
    const restRes = await fetchFn(`${url}/rest/v1/facilities?select=id&limit=1`, {
      method: "GET",
      headers: {
        apikey: publishableKey,
        Accept: "application/json",
      },
    });

    const restStatus = restRes.status;
    let errorCode: string | null = null;
    if (!restRes.ok) {
      try {
        const body = (await restRes.json()) as { code?: string };
        errorCode = body.code ?? null;
      } catch {
        errorCode = null;
      }
    }

    if (
      restStatus === 404 ||
      errorCode === "PGRST205" ||
      errorCode === "42P01"
    ) {
      return {
        classification: "SCHEMA_MISSING",
        projectReachable: true,
        authEndpointStatus: authStatus,
        restFacilitiesStatus: restStatus,
        detail:
          "Supabase project reachable and publishable credential accepted; public schema tables have not been applied yet (pending owner SQL migration).",
      };
    }

    if (restStatus === 401 || restStatus === 403 || errorCode === "42501") {
      return {
        classification: "AUTH_REQUIRED_RLS_ACTIVE",
        projectReachable: true,
        authEndpointStatus: authStatus,
        restFacilitiesStatus: restStatus,
        detail:
          "Supabase schema is present and RLS / grant lockdown actively rejects anonymous REST reads as designed.",
      };
    }

    if (restRes.ok) {
      return {
        classification: "REACHABLE_SCHEMA_READY",
        projectReachable: true,
        authEndpointStatus: authStatus,
        restFacilitiesStatus: restStatus,
        detail: "Supabase REST endpoint responded successfully.",
      };
    }

    return {
      classification: "SCHEMA_MISSING",
      projectReachable: true,
      authEndpointStatus: authStatus,
      restFacilitiesStatus: restStatus,
      detail: `Supabase REST endpoint returned HTTP ${restStatus}${errorCode ? ` (${errorCode})` : ""}.`,
    };
  } catch (error) {
    return {
      classification: "NETWORK_UNREACHABLE",
      projectReachable: false,
      authEndpointStatus: authStatus,
      restFacilitiesStatus: null,
      detail:
        error instanceof Error
          ? `REST probe failed: ${error.message}`
          : "REST probe failed.",
    };
  }
}
