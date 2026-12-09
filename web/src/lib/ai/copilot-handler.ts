/**
 * MEDNEXUS Server-Side Copilot Request Orchestrator
 *
 * Handles input validation, sliding-window rate limiting, server-only
 * workspace context loading (RLS-enforced connected mode vs canonical guest
 * mode), prompt safety guardrails, Gemini API invocation, and resilient
 * deterministic fallback. Never mutates inventory or trusts client claims.
 */

import { createInitialSimulationState } from "../../data/simulated-network";
import {
  answerCopilotDeterministically,
  type CopilotResponse,
} from "../../domain/copilot";
import {
  buildCompactCopilotSnapshot,
  type CopilotEmergencyRequestSummary,
} from "../../domain/copilot-context";
import type { SimulationNetworkState } from "../../domain/types";
import { createTransferProposal } from "../../domain/workflow";
import {
  queryGeminiDecisionIntelligence,
  type CopilotHistoryTurn,
  type GeminiClientAdapter,
} from "./gemini";

export interface CopilotApiRequestBody {
  readonly question?: unknown;
  readonly workspaceMode?: unknown;
  readonly activeFacilityId?: unknown;
  readonly activeMedicineId?: unknown;
  readonly deliveryDeadlineMinutes?: unknown;
  readonly history?: unknown;
}

export interface CopilotConnectedContextResult {
  readonly status: "ok" | "unauthenticated" | "forbidden" | "error";
  readonly userId?: string;
  readonly networkState?: SimulationNetworkState;
  readonly emergencyRequests?: readonly CopilotEmergencyRequestSummary[];
  readonly message?: string;
}

export interface CopilotHandlerResult {
  readonly httpStatus: number;
  readonly body:
    | {
        readonly ok: true;
        readonly response: CopilotResponse;
      }
    | {
        readonly ok: false;
        readonly error: string;
      };
}

export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly timestamps = new Map<string, number[]>();

  constructor(
    private readonly windowMs: number = 60_000,
    private readonly guestMaxRequests: number = 6,
    private readonly authenticatedMaxRequests: number = 15
  ) {}

  public check(
    key: string,
    isAuthenticated: boolean,
    nowMs: number = Date.now()
  ): RateLimitDecision {
    const limit = isAuthenticated
      ? this.authenticatedMaxRequests
      : this.guestMaxRequests;
    const cutoff = nowMs - this.windowMs;
    const prev = (this.timestamps.get(key) ?? []).filter((t) => t > cutoff);

    if (prev.length >= limit) {
      const oldest = prev[0] ?? nowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - nowMs) / 1000)
      );
      this.timestamps.set(key, prev);
      return { allowed: false, retryAfterSeconds };
    }

    prev.push(nowMs);
    this.timestamps.set(key, prev);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  public reset(): void {
    this.timestamps.clear();
  }
}

export const defaultCopilotRateLimiter = new SlidingWindowRateLimiter();

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function buildGuestBaselineNetworkState(): SimulationNetworkState {
  const base = createInitialSimulationState();
  const initialProposal = createTransferProposal({
    state: base,
    transferId: "tr-sig-0300",
    medicineId: "med-x",
    fromFacilityId: "hosp-b-nerul",
    toFacilityId: "hosp-a-vashi",
    requestedUnits: 40,
    proposedBy: "MEDNEXUS Recommendation Engine",
    timestampIso: base.simulationClockIso,
  });
  return initialProposal.ok ? initialProposal.state : base;
}

function isClinicalOrOutOfScopePrompt(question: string): boolean {
  const q = question.toLowerCase();
  return (
    q.includes("dosage") ||
    q.includes("prescribe") ||
    q.includes("patient") ||
    q.includes("diagnosis") ||
    q.includes("live traffic") ||
    q.includes("weather")
  );
}

export function validateCopilotInput(raw: unknown):
  | {
      readonly ok: true;
      readonly question: string;
      readonly workspaceMode: "guest" | "connected";
      readonly activeFacilityId: string;
      readonly activeMedicineId: string;
      readonly deliveryDeadlineMinutes: number;
      readonly history: readonly CopilotHistoryTurn[];
    }
  | {
      readonly ok: false;
      readonly error: string;
    } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Request payload must be a JSON object." };
  }

  const body = raw as CopilotApiRequestBody;

  if (typeof body.question !== "string") {
    return { ok: false, error: "Question must be a non-empty text string." };
  }
  const question = body.question.trim();
  if (question.length < 1 || question.length > 600) {
    return {
      ok: false,
      error: "Question length must be between 1 and 600 characters.",
    };
  }

  if (body.workspaceMode !== "guest" && body.workspaceMode !== "connected") {
    return {
      ok: false,
      error: 'Unsupported workspaceMode; expected "guest" or "connected".',
    };
  }

  const activeFacilityId =
    typeof body.activeFacilityId === "string"
      ? body.activeFacilityId.trim()
      : "hosp-a-vashi";
  if (!SAFE_ID_REGEX.test(activeFacilityId)) {
    return { ok: false, error: "Invalid activeFacilityId format." };
  }

  const activeMedicineId =
    typeof body.activeMedicineId === "string"
      ? body.activeMedicineId.trim()
      : "med-x";
  if (!SAFE_ID_REGEX.test(activeMedicineId)) {
    return { ok: false, error: "Invalid activeMedicineId format." };
  }

  let deliveryDeadlineMinutes = 60;
  if (body.deliveryDeadlineMinutes !== undefined) {
    if (
      typeof body.deliveryDeadlineMinutes !== "number" ||
      !Number.isInteger(body.deliveryDeadlineMinutes) ||
      body.deliveryDeadlineMinutes < 10 ||
      body.deliveryDeadlineMinutes > 480
    ) {
      return {
        ok: false,
        error: "deliveryDeadlineMinutes must be an integer between 10 and 480.",
      };
    }
    deliveryDeadlineMinutes = body.deliveryDeadlineMinutes;
  }

  const history: CopilotHistoryTurn[] = [];
  if (body.history !== undefined) {
    if (!Array.isArray(body.history)) {
      return { ok: false, error: "history must be an array when provided." };
    }
    for (const entry of body.history.slice(-6)) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as { role?: unknown; text?: unknown };
      if (
        (item.role === "user" || item.role === "assistant") &&
        typeof item.text === "string" &&
        item.text.trim().length > 0
      ) {
        history.push({
          role: item.role,
          text: item.text.trim().slice(0, 500),
        });
      }
    }
  }

  return {
    ok: true,
    question,
    workspaceMode: body.workspaceMode,
    activeFacilityId,
    activeMedicineId,
    deliveryDeadlineMinutes,
    history,
  };
}

export async function handleCopilotPost(params: {
  readonly rawBody: unknown;
  readonly clientKey: string;
  readonly loadConnectedContext: () => Promise<CopilotConnectedContextResult>;
  readonly rateLimiter?: SlidingWindowRateLimiter;
  readonly apiKey?: string;
  readonly configuredModel?: string;
  readonly timeoutMs?: number;
  readonly geminiAdapter?: GeminiClientAdapter;
  readonly allowGuestGemini?: boolean;
}): Promise<CopilotHandlerResult> {
  const validated = validateCopilotInput(params.rawBody);
  if (!validated.ok) {
    return {
      httpStatus: 400,
      body: { ok: false, error: validated.error },
    };
  }

  let authoritativeState: SimulationNetworkState;
  let emergencyRequests: readonly CopilotEmergencyRequestSummary[] = [];
  let rateKey = `guest:${params.clientKey}`;
  let isAuthenticated = false;

  if (validated.workspaceMode === "connected") {
    const connected = await params.loadConnectedContext();
    if (connected.status === "unauthenticated") {
      return {
        httpStatus: 401,
        body: {
          ok: false,
          error:
            connected.message ??
            "Authentication required to query connected MEDNEXUS Copilot intelligence.",
        },
      };
    }
    if (connected.status === "forbidden") {
      return {
        httpStatus: 403,
        body: {
          ok: false,
          error:
            connected.message ??
            "Active facility membership required to query connected operational records.",
        },
      };
    }
    if (connected.status === "error" || !connected.networkState) {
      return {
        httpStatus: 503,
        body: {
          ok: false,
          error:
            connected.message ??
            "Unable to load authorized operational context from PostgreSQL.",
        },
      };
    }

    authoritativeState = connected.networkState;
    emergencyRequests = connected.emergencyRequests ?? [];
    rateKey = `user:${connected.userId ?? params.clientKey}`;
    isAuthenticated = true;
  } else {
    authoritativeState = buildGuestBaselineNetworkState();
  }

  const fallback = answerCopilotDeterministically(
    {
      state: authoritativeState,
      activeFacilityId: validated.activeFacilityId,
      activeMedicineId: validated.activeMedicineId,
      deliveryDeadlineMinutes: validated.deliveryDeadlineMinutes,
    },
    validated.question
  );

  // Immediately enforce clinical / non-operational guard deterministically
  if (isClinicalOrOutOfScopePrompt(validated.question)) {
    return {
      httpStatus: 200,
      body: {
        ok: true,
        response: {
          ...fallback,
          source: "deterministic_engine",
          model: null,
          fallbackReason: null,
        },
      },
    };
  }

  // Prioritize authenticated Gemini access; keep public guest traffic deterministic
  // unless an explicit opt-in flag (paired with shared rate limiting) is configured.
  const guestGeminiEnabled =
    params.allowGuestGemini ?? process.env.ENABLE_PUBLIC_GUEST_GEMINI === "true";
  if (validated.workspaceMode === "guest" && !guestGeminiEnabled) {
    return {
      httpStatus: 200,
      body: {
        ok: true,
        response: {
          ...fallback,
          source: "deterministic_engine",
          model: null,
          fallbackReason: "guest_sign_in_required",
        },
      },
    };
  }

  const limiter = params.rateLimiter ?? defaultCopilotRateLimiter;
  const limitDecision = limiter.check(rateKey, isAuthenticated);
  if (!limitDecision.allowed) {
    return {
      httpStatus: 200,
      body: {
        ok: true,
        response: {
          ...fallback,
          source: "deterministic_fallback",
          model: null,
          fallbackReason: "rate_limited",
        },
      },
    };
  }

  const snapshot = buildCompactCopilotSnapshot({
    state: authoritativeState,
    activeFacilityId: validated.activeFacilityId,
    activeMedicineId: validated.activeMedicineId,
    deliveryDeadlineMinutes: validated.deliveryDeadlineMinutes,
    workspaceMode:
      validated.workspaceMode === "connected" ? "connected" : "guest_demo",
    emergencyRequests,
  });

  const geminiRes = await queryGeminiDecisionIntelligence({
    snapshot,
    question: validated.question,
    history: validated.history,
    apiKey: params.apiKey,
    configuredModel: params.configuredModel,
    timeoutMs: params.timeoutMs,
    adapter: params.geminiAdapter,
  });

  if (!geminiRes.ok) {
    return {
      httpStatus: 200,
      body: {
        ok: true,
        response: {
          ...fallback,
          source: "deterministic_fallback",
          model: geminiRes.model,
          fallbackReason: geminiRes.reason,
        },
      },
    };
  }

  return {
    httpStatus: 200,
    body: {
      ok: true,
      response: {
        source: "gemini",
        model: geminiRes.model,
        fallbackReason: null,
        answer: geminiRes.answer,
        bullets: geminiRes.bullets,
        ...(geminiRes.suggestedFollowUp
          ? { suggestedFollowUp: geminiRes.suggestedFollowUp }
          : {}),
      },
    },
  };
}
