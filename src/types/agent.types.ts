import type { LessonContext } from "./lesson.types.js";

// ─── Persona ─────────────────────────────────────────

export interface PersonaConfig {
  basePersona: string;
  lessonInstructions: string;
  timeInstructions: string;
  studentContext: string;
}

// ─── Agent Runtime ───────────────────────────────────

export interface AgentSession {
  sessionId: string;
  studentId: string;
  openaiSessionId?: string;
  systemPrompt: string;
  lessonContext: LessonContext;
  isActive: boolean;
  createdAt: Date;
}

// ─── Response Interception ───────────────────────────

export type AgentAction =
  | { type: "advance_ayah"; nextPara: number; nextAyah: number }
  | { type: "record_mistake"; mistake: { expected: string; received: string; mistakeType: string } }
  | { type: "encouragement"; message: string }
  | { type: "time_warning"; remainingSeconds: number }
  | { type: "end_session"; reason: string }
  | { type: "highlight_ayah"; para: number; ayah: number }
  | { type: "navigate_para"; paraId: number }
  | { type: "show_popup"; content: string; duration: number };

// ─── Tool Definitions for OpenAI ─────────────────────

export interface AgentTool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}
