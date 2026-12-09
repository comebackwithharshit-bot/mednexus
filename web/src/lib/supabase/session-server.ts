import {
  GUEST_SESSION_CONTEXT,
  loadSessionContextForUser,
  type MednexusSessionContext,
} from "./auth";
import { validateSupabaseEnv } from "./env";
import {
  SupabaseMednexusRepository,
  type ConnectedWorkspaceSnapshot,
} from "./repository";
import { createServerSupabaseClient } from "./server";

export interface ServerBootstrapPayload {
  readonly supabaseConfigured: boolean;
  readonly session: MednexusSessionContext;
  readonly connectedSnapshot: ConnectedWorkspaceSnapshot | null;
  readonly loadError: string | null;
}

/**
 * Server-side session verification + authoritative initial database load.
 * Never exposes credentials and returns GUEST_SESSION_CONTEXT when anonymous.
 */
export async function loadServerAuthAndWorkspace(): Promise<ServerBootstrapPayload> {
  const env = validateSupabaseEnv();
  if (!env.ok) {
    return {
      supabaseConfigured: false,
      session: GUEST_SESSION_CONTEXT,
      connectedSnapshot: null,
      loadError: null,
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        supabaseConfigured: true,
        session: GUEST_SESSION_CONTEXT,
        connectedSnapshot: null,
        loadError: null,
      };
    }

    const session = await loadSessionContextForUser(supabase, user);

    if (
      session.accountStatus !== "active" ||
      session.memberships.length === 0
    ) {
      return {
        supabaseConfigured: true,
        session,
        connectedSnapshot: null,
        loadError:
          "Your account has no active facility memberships assigned yet. Operational records are restricted until an administrator grants facility access.",
      };
    }

    const repo = new SupabaseMednexusRepository(supabase);
    const snapshotRes = await repo.loadWorkspaceSnapshot();
    if (!snapshotRes.ok) {
      return {
        supabaseConfigured: true,
        session,
        connectedSnapshot: null,
        loadError: snapshotRes.message,
      };
    }

    return {
      supabaseConfigured: true,
      session,
      connectedSnapshot: snapshotRes.data,
      loadError: null,
    };
  } catch (error) {
    return {
      supabaseConfigured: true,
      session: GUEST_SESSION_CONTEXT,
      connectedSnapshot: null,
      loadError:
        error instanceof Error
          ? error.message
          : "Unable to verify authenticated database session.",
    };
  }
}
