"use client";

import { useEffect, useRef, useState } from "react";
import {
  COPILOT_SUGGESTED_QUESTIONS,
  deterministicCopilotService,
  type CopilotResponse,
} from "@/domain/copilot";
import type {
  HospitalFacility,
  MedicineDefinition,
  SimulationNetworkState,
} from "@/domain/types";
import { CloseIcon, MednexusMark } from "../icons/MedicalIcons";

interface ChatMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly bullets?: readonly string[];
}

interface MednexusCopilotProps {
  readonly state: SimulationNetworkState;
  readonly activeFacility: HospitalFacility;
  readonly activeMedicine: MedicineDefinition;
  readonly criticalDeficitUnits: number;
  readonly recommendedDonorName: string | null;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function MednexusCopilot({
  state,
  activeFacility,
  activeMedicine,
  criticalDeficitUnits,
  recommendedDonorName,
  open,
  onOpenChange,
}: MednexusCopilotProps) {
  const [minimized, setMinimized] = useState(false);
  const [proactiveVisible, setProactiveVisible] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement>(null);

  // First-time proactive greeting once per browser session (~14 seconds after load)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.sessionStorage.getItem("mnx_copilot_greeted") === "1") {
      return;
    }
    const timer = window.setTimeout(() => {
      if (window.sessionStorage.getItem("mnx_copilot_greeted") !== "1") {
        window.sessionStorage.setItem("mnx_copilot_greeted", "1");
        setProactiveVisible(true);
      }
    }, 14000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages]);

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setError(null);
    setLoading(true);
    setInput("");

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const response: CopilotResponse =
        await deterministicCopilotService.answerQuestion(
          {
            state,
            activeFacilityId: activeFacility.id,
            activeMedicineId: activeMedicine.id,
          },
          trimmed
        );

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "assistant",
        text: response.answer,
        bullets: response.bullets,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setError(
        "Unable to evaluate question against current inventory context. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const proactiveMessage =
    criticalDeficitUnits > 0 && recommendedDonorName
      ? `${activeFacility.name} needs ${criticalDeficitUnits} additional ${activeMedicine.unit}s. An eligible donor has been identified in ${recommendedDonorName}. Would you like to review the recommendation?`
      : "MEDNEXUS Copilot can summarize active shortages, batch expiry risks, and stock reorder recommendations from live workspace data.";

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5 max-w-[calc(100vw-2rem)]">
      {/* Proactive Greeting Card */}
      {proactiveVisible && !open && (
        <div
          role="region"
          aria-label="MEDNEXUS Copilot proactive insight"
          className="w-[320px] sm:w-[350px] bg-[var(--mnx-surface)] border border-[var(--mnx-primary-border)] rounded-lg p-3.5 shadow-sm space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <MednexusMark className="w-5 h-5 shrink-0" />
              <span className="text-[12.5px] font-semibold text-[var(--mnx-accent)]">
                MEDNEXUS Copilot
              </span>
            </div>
            <button
              type="button"
              aria-label="Dismiss Copilot greeting"
              onClick={() => setProactiveVisible(false)}
              className="p-0.5 rounded text-[var(--mnx-text-muted)] hover:text-[var(--mnx-text-primary)]"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[13px] text-[var(--mnx-text-primary)] leading-snug">
            {proactiveMessage}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setProactiveVisible(false);
                setMinimized(false);
                onOpenChange(true);
                if (messages.length === 0) {
                  void sendQuestion(
                    criticalDeficitUnits > 0
                      ? "Why is this hospital the recommended donor?"
                      : "What should I prioritize today?"
                  );
                }
              }}
              className="px-3 py-1.5 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[12px] font-medium"
            >
              Review with Copilot
            </button>
            <button
              type="button"
              onClick={() => setProactiveVisible(false)}
              className="px-2.5 py-1.5 rounded-md text-[12px] font-medium text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Copilot Chat Panel */}
      {open && (
        <section
          aria-label="MEDNEXUS Copilot Assistant"
          style={{ boxShadow: "var(--mnx-shadow-lg)" }}
          className="mnx-panel-in w-[340px] sm:w-[400px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] overflow-hidden flex flex-col"
        >
          <div className="px-4 py-3 bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MednexusMark className="w-6 h-6 shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-[14px] font-bold leading-tight">
                  MEDNEXUS Copilot
                </div>
                <div className="text-[11px] opacity-85 truncate">
                  {activeFacility.name} · {activeMedicine.name}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label={minimized ? "Expand Copilot" : "Minimize Copilot"}
                onClick={() => setMinimized((m) => !m)}
                className="px-2 py-1 rounded hover:bg-black/10 text-[12px] font-medium"
              >
                {minimized ? "Expand" : "Min"}
              </button>
              <button
                type="button"
                aria-label="Close MEDNEXUS Copilot"
                onClick={() => onOpenChange(false)}
                className="p-1 rounded hover:bg-black/10"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!minimized && (
            <>
              <div className="px-3.5 py-2 bg-[var(--mnx-surface-secondary)] border-b border-[var(--mnx-border)] text-[11.5px] text-[var(--mnx-text-secondary)]">
                Rule-based operational assistant using verified domain outputs (Gemini API integration pending backend phase).
              </div>

              <div className="p-3.5 space-y-3 h-[280px] overflow-y-auto overscroll-contain mnx-scroll">
                {messages.length === 0 ? (
                  <div className="space-y-2">
                    <p className="text-[13px] text-[var(--mnx-text-secondary)]">
                      Ask a question or pick a suggested operational prompt below:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {COPILOT_SUGGESTED_QUESTIONS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void sendQuestion(q)}
                          className="text-left px-2.5 py-1.5 rounded-md bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[12px] text-[var(--mnx-text-primary)] transition-colors duration-150"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-lg text-[13px] ${
                          m.role === "user"
                            ? "bg-[var(--mnx-primary-soft)] border border-[var(--mnx-primary-border)] text-[var(--mnx-text-primary)] ml-6"
                            : "bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-primary)] mr-2"
                        }`}
                      >
                        <p className="font-medium">{m.text}</p>
                        {m.bullets && m.bullets.length > 0 && (
                          <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[12.5px] text-[var(--mnx-text-secondary)]">
                            {m.bullets.map((b) => (
                              <li key={b}>{b}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                    {loading && (
                      <div className="text-[12.5px] text-[var(--mnx-text-muted)]">
                        Evaluating workspace records…
                      </div>
                    )}
                    <div ref={listEndRef} />
                  </>
                )}

                {error && (
                  <div
                    role="alert"
                    className="p-2.5 rounded bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[12px] text-[var(--mnx-critical-text)]"
                  >
                    {error}
                  </div>
                )}
              </div>

              {messages.length > 0 && (
                <div className="px-3.5 py-2 border-t border-[var(--mnx-border)] flex gap-1.5 overflow-x-auto mnx-scroll">
                  {COPILOT_SUGGESTED_QUESTIONS.slice(0, 4).map((q) => (
                    <button
                      key={`chip-${q}`}
                      type="button"
                      onClick={() => void sendQuestion(q)}
                      className="px-2 py-1 rounded bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[11px] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] whitespace-nowrap shrink-0"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendQuestion(input);
                }}
                className="p-3 border-t border-[var(--mnx-border)] flex items-center gap-2"
              >
                <label htmlFor="copilot-input" className="sr-only">
                  Ask MEDNEXUS Copilot
                </label>
                <input
                  id="copilot-input"
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about shortages, expiry, donors…"
                  className="flex-1 h-9 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)] placeholder:text-[var(--mnx-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--mnx-focus)]"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  className="h-9 px-3.5 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] disabled:opacity-45 text-[var(--mnx-on-primary)] text-[13px] font-medium"
                >
                  Send
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {/* Floating Teal Pill Launcher */}
      <button
        type="button"
        onClick={() => {
          setProactiveVisible(false);
          setMinimized(false);
          onOpenChange(!open);
        }}
        aria-label={open ? "Close MEDNEXUS Copilot" : "Open MEDNEXUS Copilot"}
        aria-expanded={open}
        style={{ boxShadow: "var(--mnx-shadow-md)" }}
        className="h-10 px-3.5 rounded-full bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] border border-[var(--mnx-primary-border)] inline-flex items-center gap-2 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
      >
        <MednexusMark className="w-5 h-5 shrink-0" />
        <span>MEDNEXUS Copilot</span>
      </button>
    </div>
  );
}
