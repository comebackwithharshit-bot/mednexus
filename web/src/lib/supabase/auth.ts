/**
 * MEDNEXUS Authentication & Server-Verified Session Helpers
 *
 * IMPORTANT: Role helpers below are strictly for UI guidance (labelling and
 * disabling controls the database would reject). Authoritative RBAC and
 * tenant isolation are ALWAYS enforced by PostgreSQL RLS and RPCs.
 */

import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { FacilityId, HospitalFacility } from "../../domain/types";
import type { MembershipRole } from "./mappers";

export interface AuthMembership {
  readonly facilityId: FacilityId;
  readonly role: MembershipRole;
  readonly status: "active" | "revoked" | "pending";
}

export interface AuthenticatedUserSession {
  readonly authenticated: true;
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly accountStatus: "active" | "suspended" | "pending";
  readonly memberships: readonly AuthMembership[];
}

export interface GuestUserSession {
  readonly authenticated: false;
  readonly userId: null;
  readonly email: null;
  readonly displayName: "Guest Coordinator";
  readonly accountStatus: "guest";
  readonly memberships: readonly [];
}

export type MednexusSessionContext = AuthenticatedUserSession | GuestUserSession;

export const GUEST_SESSION_CONTEXT: GuestUserSession = {
  authenticated: false,
  userId: null,
  email: null,
  displayName: "Guest Coordinator",
  accountStatus: "guest",
  memberships: [],
};

export function hasActiveMembership(session: MednexusSessionContext): boolean {
  return (
    session.authenticated &&
    session.accountStatus === "active" &&
    session.memberships.some((m) => m.status === "active")
  );
}

export function isNetworkCoordinatorSession(
  session: MednexusSessionContext
): boolean {
  return (
    session.authenticated &&
    session.accountStatus === "active" &&
    session.memberships.some(
      (m) => m.status === "active" && m.role === "network_coordinator"
    )
  );
}

export function hasFacilityRoleInSession(
  session: MednexusSessionContext,
  facilityId: FacilityId,
  allowedRoles: readonly MembershipRole[]
): boolean {
  if (!session.authenticated || session.accountStatus !== "active") {
    return false;
  }
  return session.memberships.some(
    (m) =>
      m.status === "active" &&
      (m.role === "network_coordinator" ||
        (m.facilityId === facilityId && allowedRoles.includes(m.role)))
  );
}

export function getPrimaryFacilityForSession(
  session: MednexusSessionContext,
  facilities: readonly HospitalFacility[]
): FacilityId {
  if (session.authenticated) {
    const active = session.memberships.find((m) => m.status === "active");
    if (active && facilities.some((f) => f.id === active.facilityId)) {
      return active.facilityId;
    }
  }
  return facilities[0]?.id ?? "hosp-a-vashi";
}

export function formatRoleLabel(role: MembershipRole): string {
  switch (role) {
    case "inventory_manager":
      return "Inventory Manager";
    case "approver":
      return "Authorized Approver";
    case "network_coordinator":
      return "Network Coordinator";
    case "viewer":
      return "Read-Only Viewer";
  }
}

export async function loadSessionContextForUser(
  supabase: SupabaseClient,
  user: User
): Promise<AuthenticatedUserSession> {
  const [{ data: profile }, { data: membershipRows }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, account_status")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("facility_memberships")
      .select("facility_id, role, status")
      .eq("user_id", user.id)
      .eq("status", "active"),
  ]);

  const typedProfile = profile as {
    display_name?: string;
    account_status?: "active" | "suspended" | "pending";
  } | null;

  const memberships = ((membershipRows ?? []) as {
    facility_id: string;
    role: MembershipRole;
    status: "active" | "revoked" | "pending";
  }[]).map<AuthMembership>((m) => ({
    facilityId: m.facility_id,
    role: m.role,
    status: m.status,
  }));

  return {
    authenticated: true,
    userId: user.id,
    email: user.email ?? "authenticated@mednexus.local",
    displayName:
      typedProfile?.display_name ??
      (user.email ? user.email.split("@")[0] : "Authorized Staff"),
    accountStatus: typedProfile?.account_status ?? "active",
    memberships,
  };
}
