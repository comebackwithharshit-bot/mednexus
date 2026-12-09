import { NextResponse, type NextRequest } from "next/server";
import {
  handleCopilotPost,
  type CopilotConnectedContextResult,
} from "@/lib/ai/copilot-handler";
import { hasActiveMembership, loadSessionContextForUser } from "@/lib/supabase/auth";
import { validateSupabaseEnv } from "@/lib/supabase/env";
import { SupabaseMednexusRepository } from "@/lib/supabase/repository";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function loadServerConnectedContext(): Promise<CopilotConnectedContextResult> {
  const env = validateSupabaseEnv();
  if (!env.ok) {
    return {
      status: "error",
      message: "Supabase environment is not configured.",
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
        status: "unauthenticated",
        message: "Sign in to query connected MEDNEXUS workspace data.",
      };
    }

    const session = await loadSessionContextForUser(supabase, user);
    if (!hasActiveMembership(session)) {
      return {
        status: "forbidden",
        message:
          "Active facility membership is required to query connected operational records.",
      };
    }

    const repo = new SupabaseMednexusRepository(supabase);
    const snapshot = await repo.loadWorkspaceSnapshot();
    if (!snapshot.ok) {
      return {
        status: snapshot.code === "FORBIDDEN" ? "forbidden" : "error",
        message: snapshot.message,
      };
    }

    return {
      status: "ok",
      userId: session.userId,
      networkState: snapshot.data.networkState,
      emergencyRequests: snapshot.data.emergencyRequests,
    };
  } catch {
    return {
      status: "error",
      message: "Failed to verify session or load connected supply-chain state.",
    };
  }
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Malformed JSON request body." },
      { status: 400 }
    );
  }

  const forwarded = request.headers.get("x-forwarded-for");
  const clientIp =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local-client";

  const result = await handleCopilotPost({
    rawBody,
    clientKey: clientIp,
    loadConnectedContext: loadServerConnectedContext,
  });

  return NextResponse.json(result.body, { status: result.httpStatus });
}
